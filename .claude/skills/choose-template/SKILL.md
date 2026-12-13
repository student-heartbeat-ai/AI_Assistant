---
name: choose-template
description: Show a visual gallery of website design templates and record which one the user picks, or restyle an existing site under sites/ with a different template. Use when the user wants to choose, browse, compare, change or add a website template or design style.
argument-hint: "[folder-name]"
---

# Choose a template

[gallery.html](gallery.html), in this skill's folder, previews every template. Its `<script id="templates">` JSON block is the single definition of each one: colors, fonts, corner radius, layout and style notes.

1. **Open the gallery** with PowerShell: `Start-Process "<absolute path to>\.claude\skills\choose-template\gallery.html"`
2. **Ask** in plain chat which number they want. If you already know the kind of business, recommend one, using `goodFor`, and say why. Accept mixes ("2 with the colors of 4") and tweaks ("3 but blue").
3. **Confirm** the choice in one line.
4. **Apply it.**
   - Called from `new-website`: hand the choice back and continue there.
   - `$ARGUMENTS` names a folder under `sites/`: restyle that site. Change colors, fonts (`next/font/google`), radius and layout, and keep its text and images. Then run `npm run build` in the folder.
   - Otherwise: offer `/new-website`.

## Building from a template

Use the template's exact colors and fonts as theme tokens in `app/globals.css`. `layout` sets the hero and content shape:

- `center`: centered hero, artwork below, cards in a row.
- `split`: text beside artwork on wide screens, stacked on phones.
- `cover`: full-width hero with white text over the image or gradient.
- `list`: simple hero, then a price or menu list.

The gallery shows only the top of each page as a rough preview. The finished site should be richer: real sections, spacing, hover states and a footer. Check text contrast, especially after mixing colors.

## Adding a template

Add one object to the JSON block with the next `id` and every field the others have. If it uses a new font, add it to the Google Fonts link. If the user gives a screenshot or reference site, take its colors, type and layout as inspiration without copying its text, logo or images.
