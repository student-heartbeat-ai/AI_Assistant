---
name: run-website
description: Start a website in this repository locally so it can be viewed in the browser, given its folder name (a site under sites/, or web). Use when the user asks to run, start, preview or view a website, or to stop one.
argument-hint: "<folder-name>"
---

# Run a website locally

Folder requested: `$ARGUMENTS`

1. **Find it**, from the repository root: `sites/<name>`, then `<name>` itself (such as `web`). It must contain a `package.json` with a `dev` script. If no name was given or nothing matches, list the folders under `sites/` (plus `web`) and ask which one.
2. **Install** only if `node_modules` is missing: `npm install` in that folder.
3. **Check whether it is already running.** Next.js allows one dev server per folder. If a server from this session is already serving it, give its URL and stop here.
4. **Start** it with the Bash tool and `run_in_background: true`:
   ```bash
   cd <path> && npm run dev
   ```
   Next.js picks the next free port if 3000 is taken.
5. **Get the real URL** from the `Local:` line in the background output, then confirm the page answers:
   ```bash
   curl -s -o /dev/null -w "%{http_code}" --retry 10 --retry-connrefused --retry-delay 1 -m 90 http://localhost:<port>
   ```
   If it is not 200, read the output and report the actual error.
6. **Open it** in the default browser with PowerShell: `Start-Process http://localhost:<port>`
7. **Report** the URL. Edits to the files show up on refresh. To stop it, the user can ask; stop the background task started here, and never kill processes you did not start without asking.
