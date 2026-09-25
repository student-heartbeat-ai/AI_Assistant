# Web App Plan: Voice Recording Trigger

**Status:** planning document — nothing beyond what's marked "✅ Built" has
been implemented. Written to be reviewed before any of it is built.

**Written as a learning plan, not just a spec.** This build is explicitly
meant to teach Next.js concepts along the way, not just produce working
code — each phase below names the actual Next.js/React concepts involved
and links out to where to learn them, so you understand *why* the code is
shaped the way it is, not just *that* it works.

**Relationship to other planning docs:**
- `../scripts/PRODUCT_PLAN.md` is the overall product/business plan. Its
  Section 6d ("Slack → custom web app trigger") and Section 7 step 5
  ("Build the custom web UI") are what this document expands into an
  actual build plan.
- `../scripts/README.md`'s "Alternative to Slack" section is the
  architecture this plan implements, and its "Deploying a Next.js
  frontend on Vercel" section is how the bare app already got hosted.

---

## 1. Where this starts from (✅ already done)

| Piece | Status |
|---|---|
| Next.js 16 app scaffolded (App Router, TypeScript, Tailwind) at `web/` | ✅ Built |
| Deployed to Vercel, live at a custom domain (`ai.umaissiddiqui.com`) | ✅ Built |
| Redeploy flow (`vercel --prod`) confirmed working | ✅ Built |
| Any recording/upload/auth functionality | ❌ Not built — this plan is entirely about building this |

The app today is the default `create-next-app` starter page. Nothing in
`app/page.tsx` does anything specific to this project yet.

---

## 2. What this needs to actually do

Restated from `README.md`'s "Alternative to Slack" section, made concrete:

```
Browser (this Next.js app)
   │  record button → browser MediaRecorder API → audio Blob
   ▼
POST the audio directly to an endpoint
   (a Next.js API route, OR straight to the Val Town val — see
   Section 4 below for which)
   │  1. transcribe it (Deepgram) — same logic as valtown_slack_val/lib/transcribe.ts
   │  2. classify it (Claude) — same logic as valtown_slack_val/lib/classify.ts
   ▼
Postgres: `intents` table (same table Slack audio already writes to)
```

The end state: someone visits `ai.umaissiddiqui.com`, logs in, presses
record, speaks, and their voice note lands in the same `intents` queue a
Slack voice memo does today — indistinguishable to everything downstream
(`process_inventory_intents.py`, future category workers).

---

## 3. Build phases

Each phase is independently useful and demoable — you should be able to
stop after any phase and have something that works, even if earlier than
the full feature.

### Phase 1: Record audio in the browser (no backend yet)

**Goal:** press a button, see/hear that a recording happened, entirely
client-side. No Deepgram, no Claude, no database — just proving the
browser mechanics work before wiring anything else to them.

**What you'll build:** a client component with a record/stop button using
`navigator.mediaDevices.getUserMedia()` and the `MediaRecorder` API,
storing the result as a `Blob` and offering a playback `<audio>` element
so you can hear what was captured.

**Next.js/React concepts this teaches:**
- **Client Components** (`"use client"` directive) — this is the first
  place you'll need one. Everything in `create-next-app`'s default
  `app/page.tsx` is a **Server Component** by default in the App Router;
  browser-only APIs like `MediaRecorder` can only run in a Client
  Component. Understanding *why* that split exists (Server Components
  render on the server and ship no JS to the browser for that component;
  Client Components hydrate and run in the browser) is one of the more
  important App Router concepts to actually understand, not just
  memorize.
- **React state** (`useState`) — tracking recording state (idle/
  recording/stopped) and the resulting audio blob.
- **`useRef`** — `MediaRecorder` and the `<audio>` element are both things
  you hold a persistent reference to across renders, a natural first use
  case for `useRef` vs. `useState`.
- **Browser permissions** — `getUserMedia` triggers a real browser
  mic-permission prompt; worth understanding how to detect/handle denial.

**Definition of done:** a page at (e.g.) `/record` where pressing a button
asks for mic permission, records while held/toggled, and lets you play
the result back immediately, all without leaving the browser.

---

### Phase 2: Upload the recording somewhere

**Goal:** the recorded Blob leaves the browser and arrives at a server,
which just logs/confirms receipt — no transcription/classification yet.
Proves the upload plumbing before adding the expensive API calls on top.

**What you'll build:** a Next.js **API Route** (`app/api/record/route.ts`)
that accepts a `POST` with the audio bytes and returns a success response.
The client sends the Blob via `fetch()`.

**Next.js/React concepts this teaches:**
- **API Routes / Route Handlers** — the App Router convention
  (`app/api/<name>/route.ts` exporting a `POST` function) for writing
  server-side endpoints inside a Next.js app, as opposed to needing a
  wholly separate backend. This is the first genuinely new *server-side*
  Next.js concept in this plan.
- **`Request`/`Response` (Web standard APIs)** — Next.js Route Handlers
  use the same `Request`/`Response` objects as browser `fetch`, not a
  framework-specific request/response object like older Next.js
  (`pages/api`) or Express used — worth knowing this is intentionally
  web-standard, portable knowledge.
- **`FormData` / binary body handling** — sending a `Blob` from the
  client and reading raw bytes server-side.

**Decision point reached here — see Section 4**: does this API route do
real work itself, or does it just forward to the Val Town val? Answering
that shapes the rest of this phase.

**Definition of done:** pressing record, stopping, and uploading shows a
success confirmation in the browser, and you can see the request
logged (Vercel's function logs, or a `console.log` visible in `vercel
dev`).

---

### Phase 3: Wire it to transcription + classification + the database

**Goal:** a real voice note recorded on the web app lands in `intents`,
provably — the actual feature.

**What you'll build:** depends on the Section 4 decision, but either way,
this phase makes the Phase 2 endpoint actually call Deepgram, then Claude,
then insert into Postgres — the same three steps
`valtown_slack_val/lib/transcribe.ts`, `lib/classify.ts`, and `lib/db.ts`
already do for Slack audio, reused or ported.

**Next.js/React concepts this teaches:**
- **Environment variables in Next.js** (`.env.local`, `process.env.*`,
  and the client/server split — a var is only available in the browser if
  prefixed `NEXT_PUBLIC_`, otherwise it's server-only by default, which
  matters a lot for keeping `ANTHROPIC_API_KEY`/`DATABASE_URL` off the
  client).
- **Loading/pending UI state** — this call chain (upload → transcribe →
  classify → insert) takes a few seconds; showing that honestly in the UI
  (a spinner, a "processing..." state) rather than a frozen button is a
  real, common React pattern worth doing properly here.
- **Error handling across an async chain** — what the UI shows if
  Deepgram fails vs. Claude fails vs. the database write fails; a good
  opportunity to practice distinguishing failure modes in the UI rather
  than one generic "something went wrong."

**Definition of done:** record a real voice note on the deployed
`ai.umaissiddiqui.com`, and within a few seconds, a new row appears in
`intents` with a correct transcript, category, and understood-intent —
verified the same way the Slack pipeline was verified (a direct SQL
query), so this phase has the exact same proof bar the Slack integration
already met.

---

### Phase 4: Authentication

**Goal:** the page isn't open to anyone with the URL. Currently nothing
stops that — this phase is what makes it safe to actually share the link.

**What you'll build:** some login gate in front of the record page. Exact
approach is an open decision — see Section 5.

**Next.js/React concepts this teaches:**
- **Middleware** (`middleware.ts`) — Next.js's mechanism for running code
  before a request reaches a page/route, the usual place an
  auth-redirect check lives.
- **Sessions/cookies in Next.js** — however auth is implemented, this is
  where you'll learn how a logged-in state actually persists across
  requests in this framework.
- Depending on the auth choice: **Server Actions** (if using a
  form-based login) or working with a third-party auth SDK's Next.js
  integration.

**Definition of done:** visiting `/record` while logged out redirects to
a login page; only an authenticated user can reach the recording feature
or trigger the upload endpoint.

---

## 4. Open decision: does the Next.js app do the work, or forward to Val Town?

Two real options, not yet decided — worth discussing before Phase 2:

**Option A — Next.js API route does the real work** (calls Deepgram,
Claude, and Postgres directly, using `npm` packages instead of the val's
Deno/JSR equivalents).
- Pro: one codebase, one deployment, no cross-service call.
- Con: duplicates logic that already exists and is tested in
  `valtown_slack_val/lib/*` — the transcribe/classify/db logic would need
  to be written twice (once in Deno for Slack, once in Node for the web
  app) and kept in sync, or genuinely shared.

**Option B — Next.js API route just forwards to the Val Town val**
(POSTs the audio to a new or existing val endpoint, val does the real
work exactly as it already does for Slack).
- Pro: zero duplicated logic — the val's `lib/transcribe.ts`,
  `lib/classify.ts`, `lib/db.ts` are reused as-is, already tested.
- Con: an extra network hop; the Next.js app becomes a thin
  pass-through rather than doing meaningful server-side work itself
  (which cuts against some of the *learning* value of Phase 3's API-route
  concepts, if the route ends up being little more than a proxy).

**A middle option worth naming**: Option B for now (fastest, reuses
proven code, keeps the "one source of truth" property the multi-tenant
plan already leans on), with Option A as a later refactor once/if the
Next.js app needs to do more than just this one thing. This avoids
committing to duplicated logic while the shape of the whole system is
still changing.

---

## 5. Open decision: which auth approach for Phase 4?

Not yet decided. Real options, roughly in order of setup effort:

- **A shared password / access code** — simplest possible gate, fine for
  a personal POC, not appropriate once real users exist.
- **Vercel's own or a third-party auth SDK** (e.g. Clerk, Auth.js/
  NextAuth, Better Auth — the same "Managed Better Auth" Neon offers,
  mentioned when comparing Neon Functions, could also be relevant here
  since the database is already on Neon) — real user accounts, more
  setup, the right choice once this has actual users.
- **Val Town's own OAuth pattern** (mentioned in `README.md`'s
  "Alternative to Slack" section) — only sensible if the users already
  have Val Town accounts, which is unlikely for this use case.

Given the "learning experience" framing, this is a good candidate to
research together when Phase 4 is reached, rather than pre-deciding here.

---

## 6. What this does NOT cover

To keep this plan honest about its scope:

- **Multi-tenancy** — this plan builds the recording feature for a single
  user/tenant (you). Wiring it to the multi-tenant schema
  (`scripts/intent_schema_multitenant.sql`) and resolving which tenant a
  logged-in user belongs to is `PRODUCT_PLAN.md` Section 6b's job, not
  this document's.
- **Replacing Slack** — per `README.md`'s framing, this is an
  *additional* trigger, not necessarily a replacement. Nothing here
  removes the Slack integration.
- **Anything about categories beyond Inventory** — same gap as the rest
  of the project (`PRODUCT_PLAN.md` Section 3); this plan doesn't change
  how many categories have working action-workers.
