# Slack Voice → Intent Queue → Inventory Pipeline

Turns a voice memo posted in a Slack channel into a classified, queryable
row in Postgres within a couple of seconds — no polling, no manual
transcription. One category (`Inventory`) also has an automated worker that
turns the classified intent into a real SQL update against an inventory
table.

```
Slack voice memo
   │  (Slack Events API webhook, real-time push)
   ▼
Val Town HTTP val  (Deno/TypeScript)
   │  1. verify the request is really from Slack
   │  2. ack Slack within 3s, keep working after
   │  3. download the audio from Slack
   │  4. transcribe it (Deepgram)
   │  5. classify it (Claude: category + understood intent +
   │     speaker guess + confidence)
   ▼
Postgres: `intents` table  (queue_status = 'pending')
   │
   │  (separate, on-demand/scheduled step — one per category)
   ▼
process_inventory_intents.py  (Python)
   │  reads pending Inventory intents, asks Claude to generate SQL
   │  against your real schema, validates it, executes it
   ▼
Postgres: your inventory table, updated
```

Everything from "Slack" to "row lands in `intents`" is fully automatic and
live. Turning a queued intent into an actual inventory change is a
separate, deliberately-gated step (see [Why a manual gate](#why-a-manual-gate-on-execution)).

This repo currently wires up **one** category worker (`Inventory`). The
`intents` table already classifies into 14 categories (Customer Support,
Documentation, Messaging, Reminder, Invoice, etc.) — adding a worker for
another category means writing one script in the shape of
`process_inventory_intents.py` that reads `WHERE category_name = '<Category>'`.

---

## What you need before you start

Two kinds of prerequisites: **accounts** (things you sign up for, once,
in a browser) and **local tools** (things installed on the machine you're
setting this up from). The web-app row/section is only needed if you're
also building the [Next.js recording frontend](../web/WEB_APP_PLAN.md) —
skip it if you only want the core Slack → Postgres pipeline.

### Accounts

| Thing | Where to get it |
|---|---|
| A Slack workspace where you can create apps | slack.com, admin access to create apps |
| A Val Town account | val.town — free tier works |
| A Postgres database | **Neon** (recommended — free, no card required, see step 1 below), Supabase, RDS, or any reachable Postgres 13+ |
| A Deepgram account | console.deepgram.com — free tier works, **$200 free credit on signup**, no card required |
| An Anthropic API key | console.anthropic.com/settings/keys |
| *(web app only)* A Vercel account | vercel.com/signup — free Hobby tier, no card required |
| *(web app only)* A domain, if you want a custom one mapped | any registrar (Namecheap, GoDaddy, Cloudflare, Route 53, etc.) — not required to deploy, only to map a custom domain |

### Local tools

| Tool | Why it's needed | Check you have it |
|---|---|---|
| **Python 3.11+** | Runs `process_inventory_intents.py`, the Inventory queue worker | `python --version` |
| **pip** | Installs the Python dependencies in `requirements.txt` | `pip --version` (ships with Python) |
| **A way to run SQL against Postgres** | Applying `intent_schema.sql`/`schema.sql`. Either the `psql` CLI, or just `psycopg` (already a Python dependency here — the setup steps below use it directly via a short Python snippet, so a separate `psql` install isn't strictly required) | `psql --version`, or skip it and use the Python approach in step 2 |
| *(web app only)* **Node.js 20+ and npm** | Runs/builds the Next.js app, and installs the Vercel CLI | `node --version`, `npm --version` |
| *(web app only)* **Vercel CLI** | Deploys the web app from your machine | installed in step form below (`npm install -g vercel`) — not needed ahead of time |
| **git** (recommended, not strictly required) | Version-controlling your copy of this setup, and the easiest way to connect the web app to Vercel's auto-deploy-on-push flow later | `git --version` |

Total setup time for someone who already has all the accounts above:
**15–25 minutes** for the core pipeline, almost all of it clicking through
UI screens; add **~10 minutes** for the web app if you're doing that too.
The code itself needs no edits for a standard setup — only env vars.

Everything in this stack is free to set up and test at demo scale: Val
Town, Slack apps, Neon Postgres, Deepgram's signup credit, and Vercel
(including a custom domain, once you own the domain itself) all have
genuinely free tiers with no card required. The only unavoidable real cost
is Anthropic API usage once you're actually running transcripts through
it — see [What this costs](#what-this-costs) below, which works out to
roughly half a cent per voice memo.

---

## 1. Get a free Postgres database (Neon)

If you don't already have a Postgres database, **Neon** is the easiest
free option — no card required, and its certificate is already trusted by
Deno's default trust store (unlike AWS RDS — see pitfall #3 below), so
`lib/db.ts` needs no special TLS handling against it.

1. Go to **https://console.neon.tech** and sign up (GitHub, Google, or
   email — no card needed).
2. **Create a project.** Any region close to you is fine.
3. Neon immediately shows a connection string, shaped like:
   ```
   postgresql://<user>:<password>@<endpoint>.neon.tech/<dbname>?sslmode=require
   ```
   Copy it — this is your `DATABASE_URL` for steps 2, 4, and 5 below.

**One thing to know about Neon's free tier:** the database **auto-suspends
after ~5 minutes of inactivity** and wakes back up on the next query,
usually in under a second, occasionally a couple of seconds. For a
demo/low-traffic setup like this, that's unnoticeable — but if you're
mid-demo and it's the very first request in a while, expect a small delay
on just that one request.

Already have a Postgres database elsewhere (Supabase, RDS, etc.)? Skip
this step and use its connection string instead — everything below still
applies, except AWS RDS specifically needs the extra TLS handling
described in pitfall #3.

---

## 2. Create the database schema

Run both SQL files against your Postgres database (the Neon connection
string from step 1, or your own), in this order:

```bash
psql "$DATABASE_URL" -f intent_schema.sql
psql "$DATABASE_URL" -f schema.sql
```

- **`intent_schema.sql`** creates the category-agnostic queue:
  `categories` (seeded with 14 categories), `ai_users` (seeded with example
  names — edit this INSERT list to your actual team before running it),
  and `intents` (the queue itself).
- **`schema.sql`** creates the example `Inventory` category's own tables:
  `lots`, `laptop_items`, `inventory_events`, `inventory_update_review`.
  **This part is just an example schema for a laptop-reselling business.**
  Replace it with your own inventory table shape — the only hard
  requirement is that `process_inventory_intents.py` can introspect it via
  `information_schema` and that its columns support the kind of relative
  `quantity = quantity - N` updates the prompt asks the model to generate.

Both files are idempotent (`CREATE TABLE IF NOT EXISTS`, `ON CONFLICT DO
NOTHING`) — safe to re-run.

**Before running `intent_schema.sql`**, edit this block to your real team's
names:

```sql
INSERT INTO ai_users (user_name) VALUES
    ('Usman'),
    ('Umais'),
    ('Arshad'),
    ('Kiran'),
    ('Not Identified')   -- keep this row; it's the required fallback
ON CONFLICT (user_name) DO NOTHING;
```

The classifier matches a speaker to this list **only if they say their name
out loud** in the recording (e.g. "this is Arshad"). It never guesses from
voice alone, and always falls back to `'Not Identified'` — that row must
exist.

---

## 3. Create a Slack app

Go to **https://api.slack.com/apps → Create New App → From scratch**. Name
it, pick your workspace.

### 3a. Bot token scopes

**OAuth & Permissions → Scopes → Bot Token Scopes** — add:

- `channels:history` (public channel audio) and/or `groups:history`
  (private channel audio)
- `files:read`
- `channels:read` and/or `groups:read`

Click **Install to Workspace**, approve it. Copy the **Bot User OAuth
Token** (`xoxb-...`) that appears — you'll need it in step 5.

### 3b. Invite the bot to the channel

In Slack, open the channel you want to monitor and run:

```
/invite @YourBotName
```

**This step is easy to skip and causes a confusing failure.** If the
channel is private, the bot must be explicitly invited before it can see
the channel *exists at all* — `conversations.list`/`conversations.history`
return `channel_not_found`, not a permissions error, which looks like a
wrong channel ID even when the ID is correct.

### 3c. Turn off Socket Mode if it's on

Check **Settings → Socket Mode**. If it's **enabled**, turn it **off**.

**This is the single most important step and the easiest to miss.** Socket
Mode routes all Slack events over a persistent WebSocket to a local
process — when it's on, Slack **never delivers events to an HTTP Events
API URL**, even if that URL is correctly configured and shows "Verified".
A Slack app scaffolded from a template (e.g. Bolt for Python + ngrok) often
has this on by default. If events aren't reaching your val and the val's
logs show zero incoming traffic, this is almost certainly why.

### 3d. Event Subscriptions

You'll finish this step in 2e, after the val exists and gives you a URL —
come back here once you have it.

**Features → Event Subscriptions → Enable Events**, then:

- **Request URL**: `https://<your-val-endpoint>/events` (from step 4)
- **Subscribe to bot events**: add `message.channels` (public channel) and
  `message.groups` (private channel)

If Slack's bot-event picker UI shows an empty search box with no results
even for a plain "message" search, don't fight the UI — go to
**App Manifest** in the left sidebar instead, and add the event names
directly as JSON/YAML:

```json
"settings": {
  "event_subscriptions": {
    "request_url": "https://<your-val-endpoint>/events",
    "bot_events": ["message.channels", "message.groups"]
  }
}
```

and add the matching scopes under `oauth_config.scopes.bot` too (same
names as step 3a). Save, reinstall if prompted (this rotates the bot
token — copy the new one).

### 3e. Signing secret

**Settings → Basic Information → App Credentials → Signing Secret** → click
**Show**, copy it. You'll need it in step 5.

---

## 4. Create the Val Town val

The val lives in this repo under [`valtown_slack_val/`](valtown_slack_val/)
as a local mirror of what should be deployed. To deploy it:

1. Create a new **HTTP val** on val.town (or remix an HTTP template).
2. Copy [`valtown_slack_val/main.tsx`](valtown_slack_val/main.tsx) into
   the val's `main.tsx`.
3. Create a `lib/` directory in the val and copy in, unchanged:
   - [`lib/slack-utils.ts`](valtown_slack_val/lib/slack-utils.ts) — Slack
     request signature verification
   - [`lib/transcribe.ts`](valtown_slack_val/lib/transcribe.ts) — Deepgram
     transcription
   - [`lib/classify.ts`](valtown_slack_val/lib/classify.ts) — Claude
     classification
   - [`lib/db.ts`](valtown_slack_val/lib/db.ts) — Postgres access (**read
     the TLS note at the top before deploying** — see
     [Known pitfalls](#known-pitfalls-we-actually-hit) below)
4. Val Town gives the val a permanent HTTP endpoint, e.g.
   `https://<handle>--<hash>.web.val.run`. That's your `<your-val-endpoint>`
   from step 3d.
5. Make sure the val's **HTTP access** is set to **public** (not
   restricted) — Slack is a machine caller with no Val Town login, so a
   restricted/gated val will never receive the webhook.

### Environment variables (Val Town → this val → Environment Variables)

| Key | Value | Where it's from |
|---|---|---|
| `DEEPGRAM_API_KEY` | your Deepgram key | console.deepgram.com |
| `TRANSCRIBE_SHARED_SECRET` | any random string you pick | generate one yourself (e.g. `python -c "import secrets; print(secrets.token_urlsafe(32))"`) — this guards the raw `POST /` transcription endpoint from being called by strangers |
| `SLACK_SIGNING_SECRET` | from step 3e | Slack app → Basic Information |
| `SLACK_BOT_TOKEN` | from step 3a (`xoxb-...`) | Slack app → OAuth & Permissions |
| `ANTHROPIC_API_KEY` | your Anthropic key | console.anthropic.com/settings/keys |
| `DATABASE_URL` | your Postgres connection string | your DB provider |

Env var changes take effect on the **next request** — no redeploy needed.

### Verify it deployed correctly

```bash
curl -X POST "https://<your-val-endpoint>/events" \
  -H "Content-Type: application/json" \
  -d '{"type": "url_verification", "challenge": "test123"}'
```

Should return `200` with body `test123`. If instead you get a 500 with a
`TypeError`/`ERR_MODULE_NOT_FOUND` about `@std/fmt/colors` or similar, see
[Known pitfalls](#known-pitfalls-we-actually-hit).

Now go back to step 3d and paste this URL as the Request URL — Slack will
immediately re-run this exact check itself and show a green "Verified"
checkmark on success.

---

## 5. Set up the local Inventory worker

```bash
cd scripts
pip install -r requirements.txt
cp .env.example .env
```

Edit `.env`:

```bash
DATABASE_URL=postgresql://user:password@host:5432/dbname
INVENTORY_TABLES=public.laptop_items     # comma-separated allowlist — replace with your real table(s)
ANTHROPIC_API_KEY=sk-ant-...             # or leave blank if you use `ant auth login`
```

`INVENTORY_TABLES` is a hard allowlist — the worker refuses to run any
generated SQL against a table not in this list, and refuses to run at all
if it's empty.

---

## 6. Test it end-to-end

1. Post a voice memo in the Slack channel the bot is in.
2. Within a few seconds, check the queue:

   ```sql
   SELECT intent_id, raw_text, understood_intent,
          (SELECT category_name FROM categories WHERE category_id = i.category_id) AS category,
          queue_status, created_at
   FROM intents i ORDER BY created_at DESC LIMIT 5;
   ```

   You should see a new row with `queue_status = 'pending'`.

3. Drain the Inventory queue:

   ```bash
   python process_inventory_intents.py --dry-run   # see what SQL it would run, without running it
   python process_inventory_intents.py              # actually apply it
   ```

If nothing lands in `intents` after posting audio, check the val's logs
(Val Town → your val → Logs) — every step logs what it's doing
(`[Events] Dispatching...`, `[Process] Queued intent_id=...`), so the logs
will tell you exactly which stage failed.

---

## Why a manual gate on execution

Classification (Slack → `intents`) is fully automatic and safe to leave
unattended — it only ever *reads* Slack and *inserts* into a queue table.

Turning a queued intent into a real database *write* is where a
misheard transcript could do real damage (e.g. "sold three" misheard as
"sold free"), so `process_inventory_intents.py` has several independent
safety checks before it ever executes anything:

- The model may only emit `UPDATE`/`INSERT` (never `DELETE`/`DROP`/DDL) —
  enforced by the prompt **and independently re-checked** by the script,
  which doesn't trust the model's output blindly.
- Generated SQL may only reference tables in `INVENTORY_TABLES`.
- Before running an `UPDATE`, the script re-runs its `WHERE` clause as a
  `SELECT COUNT(*)`. If it doesn't match **exactly one row** (zero or
  multiple matches), the statement is **not** executed — it's staged in
  `inventory_update_review` for a human to resolve instead.
- Every statement runs in its own transaction; a failure rolls back and
  moves on rather than aborting the whole batch.
- Everything is logged to `inventory_updates.log`.

Running `process_inventory_intents.py` is currently a manual/on-demand
step (or put it in cron/Task Scheduler if you want it to run periodically)
rather than something the val triggers automatically — that's a
deliberate choice, not a limitation. If you want full automation, the val
could call this same logic (ported to TypeScript) immediately after
inserting an Inventory intent, the same way `/events` calls `/process`.

---

## What this costs

**Standing this up for a demo is free.** Val Town, Slack apps, Neon
Postgres (step 1), and Deepgram's $200 signup credit all have genuinely
free tiers with no card required. The only real, unavoidable cost is
**Anthropic API usage**, which is billed per call from the first request —
see the worked example below for how small that actually is.

Once you're running real volume past a demo, two external APIs are billed
per use: **Deepgram** (transcription, though the free credit covers a lot
of usage before it runs out) and **Anthropic** (classification, and SQL
generation if you run the Inventory worker).

Prices below are what each provider publicly listed at the time this was
written — check **deepgram.com/pricing** and **claude.com/pricing**
yourself for current rates before budgeting, since providers change these.

### Deepgram (transcription)

- Pay-as-you-go, pre-recorded audio, Nova-3 monolingual: **~$0.0043/minute**
  of audio (i.e. **~$0.26/hour**). Nova-2 (what `lib/transcribe.ts` defaults
  to) is priced similarly; check the console for the exact current rate.
- **New accounts get $200 in free credit automatically**, no card required
  to start — this is very likely where a credit balance around that amount
  came from if you're seeing one and didn't add it yourself.
- Billed by audio duration, not by number of requests.

### Anthropic (classification + SQL generation)

Claude Sonnet 5 (what this pipeline uses throughout — `MODEL_ID` in
`lib/classify.ts` and `process_inventory_intents.py`):

- **Input**: $2 per million tokens
- **Output**: $10 per million tokens

Each classification or SQL-generation call is small: a short system prompt
(a few hundred tokens), a one-sentence transcript, and a short structured
JSON response (well under 200 output tokens). A single call typically uses
on the order of **300–600 input tokens and 50–150 output tokens**.

### Worked example: cost per voice memo

For one typical short voice memo (~15–20 seconds of audio) that gets
classified **and** processed by the Inventory worker (so both Anthropic
calls happen):

| Step | Rough cost |
|---|---|
| Deepgram transcription (~20 sec audio) | ~$0.0014 |
| Claude classification call (`lib/classify.ts`) | ~$0.002 |
| Claude SQL-generation call (`process_inventory_intents.py`) | ~$0.002 |
| **Total per voice memo** | **≈ $0.005 (half a cent)** |

At that rate: **100 voice memos/day ≈ $0.50/day ≈ ~$15/month.** Even a
fairly active team posting dozens of updates a day will likely stay under
a few dollars a month on these two APIs combined — the dominant real cost
in a setup like this is almost always the Postgres hosting, not the AI
calls.

### Reducing cost further

- **Prompt caching** (Anthropic): if you extend the classification prompt
  to be much longer (e.g. a large schema description, many examples), add
  `cache_control` to the stable parts — cached reads are ~90% cheaper.
  Not worth doing for the current short prompts.
- **Cheaper model for classification**: swapping `MODEL_ID` to
  `claude-haiku-4-5` ($1/$5 per million tokens) roughly halves the
  Anthropic cost, at some accuracy cost for the category/speaker guess.
  SQL generation (which touches real data writes) is a worse candidate to
  downgrade than classification.
- **Deepgram model choice**: `nova-2`/`nova-3` monolingual is already the
  cheaper tier versus multilingual or Whisper-large; only switch to
  `whisper-large` (via the `model`/`language` params already wired up in
  `lib/transcribe.ts`) when you actually need non-English support, since
  it's a different price point.

---

## Alternatives to Val Town: AWS Lambda, Azure Functions, or Neon Functions

Val Town was chosen here because it needs zero infrastructure to manage —
no deploy pipeline, no cold-start tuning, a built-in secrets UI, and a
permanent HTTPS URL the moment you save a file. If you'd rather run this
on infrastructure you already operate (e.g. an existing AWS or Azure
account, or you're already on Neon for step 1's database and want fewer
moving parts), the same three routes (`/`, `/events`, `/process`) can be
ported to a serverless function elsewhere. This section explains what
changes conceptually — none of these are ready-to-deploy alternative
implementations.

**The one property that actually matters most for this specific
architecture: Val Town keeps running code after an HTTP handler returns
its response, with no API to opt into that — it's just how the runtime
behaves.** That's what makes the fire-and-forget pattern in `/events`
(ack Slack immediately, then keep working on the transcription/
classification in the background) work as a single unawaited `fetch()`
call with zero extra infrastructure. AWS Lambda, Azure Functions, and Neon
Functions can all freeze or terminate execution the instant a response is
sent, so achieving the same "ack fast, finish slow work after" behavior
on any of them requires you to explicitly build it — a second function
plus a real queue (SQS/EventBridge, Storage Queue/Service Bus, or Upstash
QStash/Inngest) rather than one unawaited call. Worth noting this isn't a
Val Town invention either — Cloudflare Workers exposes the same behavior
explicitly via a `waitUntil()` API, and Vercel Edge Functions have an
equivalent. Val Town's distinction among the options compared here is
that you get this behavior automatically, not that it's the only platform
capable of it.

### What stays the same

The actual logic in `lib/transcribe.ts`, `lib/classify.ts`, and
`lib/slack-utils.ts` is plain TypeScript/JavaScript with no Val Town-
specific APIs — it's portable almost as-is to any Node.js-based Lambda or
Azure Function. `lib/db.ts` would swap `jsr:@db/postgres` for `pg` (npm)
or `postgres` (npm), which are more standard in a Node runtime anyway.

### What has to change

| Concern | Val Town | AWS Lambda | Azure Functions |
|---|---|---|---|
| **HTTP entrypoint** | Automatic — saving an HTTP val gives it a URL | Needs a **Function URL** or **API Gateway** in front of the Lambda | Needs an **HTTP trigger** binding (built into the Functions runtime) |
| **Secrets** | Val Town's own env var UI | **AWS Secrets Manager** or Lambda environment variables (less secure — plaintext in the console/CLI) | **Azure Key Vault** or Function App application settings |
| **Cold starts** | Effectively none (Val Town's runtime is always warm for typical traffic) | Real cold starts (100ms–several seconds) unless you pay for **Provisioned Concurrency** — matters because Slack requires an ack within 3 seconds | Real cold starts on the Consumption plan; the **Premium plan** avoids this |
| **The CA-bundle fetch in `lib/db.ts`** | Fetched once per isolate, cached | Same idea works, but a cold Lambda re-fetches it — consider bundling the PEM file as a static asset instead of fetching at runtime | Same — bundle it as a file in the deployment package |
| **Fire-and-forget `/process` call** | A plain unawaited `fetch()` to the val's own URL works fine | Lambda **does not reliably continue running code after the handler returns** — the unawaited-fetch trick is not safe here. Use **Lambda async invocation** (`InvocationType: Event`) to call a second Lambda, or push the job to **SQS/EventBridge** and have a separate Lambda consume it | Similarly, use a **queue trigger** (Storage Queue or Service Bus) instead of an unawaited internal call — Azure Functions can also just be genuinely async more easily via **Durable Functions** |
| **Deployment** | Save a file in the web UI or via API | Zip/container upload, or a framework like **AWS SAM** / **Serverless Framework** / **CDK** | Zip deploy, or **Azure Functions Core Tools** / **CI/CD via GitHub Actions** |
| **Logs** | Val Town's built-in Logs tab | **CloudWatch Logs** | **Application Insights** / Log Stream |

### The one structural change that actually matters

Val Town's fire-and-forget pattern (`/events` fires an unawaited `fetch()`
to `/process` and returns immediately) exists specifically to satisfy
Slack's 3-second ack window while still doing slow work (transcription +
classification can take several seconds). **This pattern does not
translate directly to Lambda or Azure Functions** — both platforms can
freeze or terminate execution once the handler returns a response, so an
unawaited async call started in the handler isn't guaranteed to finish.

The correct shape on either platform is a **two-function, queue-mediated**
design:

```
Slack → API Gateway / HTTP trigger → Function A (fast)
                                         │ verifies signature, acks Slack
                                         │ immediately, and enqueues the
                                         │ event
                                         ▼
                                  SQS / EventBridge (AWS)
                                  Storage Queue / Service Bus (Azure)
                                         │
                                         ▼
                                  Function B (slow) — triggered by the
                                  queue, does transcription + classification
                                  + the Postgres insert, with no 3-second
                                  deadline pressure
```

This is more moving parts than Val Town's single-file version, but it's
also more robust — a queue gives you automatic retries on failure, which
the current unawaited-`fetch()` approach does not.

### Neon Functions

If your database is already on Neon (step 1), Neon also offers its own
serverless compute product — **Neon Functions** — that runs Node.js
functions co-located with your database and can receive inbound HTTP
webhooks (Neon's own docs list hosting Discord, Telegram, and WhatsApp
bots as example use cases, the same shape as receiving Slack's webhook
here).

**What would be genuinely better** than the current Val Town setup: zero
network hop and zero connection-string/TLS handling to reach Postgres —
the entire RDS-CA-bundle workaround in `lib/db.ts` (pitfall #3 below)
would simply not exist as a problem, since the function and the database
are the same platform.

**What's the same structural blocker as Lambda/Azure Functions**: Neon's
own documentation states plainly that "Functions fit request/response
work" and explicitly recommends pairing with a separate queue service
(**Upstash QStash** or **Inngest** are the two they name) for any
background/async work — i.e. the exact same fire-and-forget pattern
`/events` relies on today to satisfy Slack's 3-second ack window **is not
supported**, for the same underlying reason it isn't on Lambda or Azure
Functions. The same two-function, queue-mediated design described above
applies here too, with Upstash QStash or Inngest standing in for SQS/
Storage Queue.

**Unlike the Lambda/Azure comparison, this one is unvalidated** — nothing
in this repo has actually been run on Neon Functions. Val Town's version
of this pipeline has been tested live multiple times; treat Neon Functions
as a promising but unproven option for this specific use case until
someone actually builds and tests it.

**Where Neon Functions would be the clear best fit, with no caveats**: the
["Alternative to Slack" web app](#alternative-to-slack-a-web-app-that-records-audio-directly)
described below. A browser upload is a synchronous request the page is
already waiting on — there's no 3-second external deadline to race, so
"functions fit request/response work" stops being a limitation at all,
and the co-located-database advantage still applies. If the web-app
trigger gets built, Neon Functions is worth evaluating first before
Val Town, Lambda, or Azure Functions for that specific piece.

---

## Alternative to Slack: a web app that records audio directly

If Slack isn't the right interface for a given use case — e.g. non-Slack
users, a public-facing tool, or wanting a dedicated record button instead
of "post in a channel" — the Slack-specific parts of this pipeline
(`/events`, `lib/slack-utils.ts`, and the Slack file-download step in
`lib/transcribe.ts`) can be replaced by a small web page that records
audio in the browser and uploads it directly. This section describes the
architecture; it is not built in this repo.

### Architecture

```
Browser (web page)
   │  navigator.mediaDevices.getUserMedia({ audio: true })
   │  + MediaRecorder API → records a Blob (e.g. audio/webm or audio/mp4)
   ▼
POST the audio Blob directly to a new endpoint
   (same val / Lambda / Azure Function, minus the Slack-specific routes)
   │  1. transcribe it (Deepgram) — same as today
   │  2. classify it (Claude) — same as today
   ▼
Postgres: `intents` table
```

### What gets removed

- `/events` and `/process`'s Slack-signature-verification branch
  (`isValidSlackRequest` in `lib/slack-utils.ts`) — no longer needed, since
  there's no webhook to verify.
- The Slack file-download step in `transcribeAudioUrl` (the
  `audioAuthHeader`/Slack bot token path) — the browser sends audio bytes
  directly, so there's no Slack file URL to fetch.
- `SLACK_BOT_TOKEN` and `SLACK_SIGNING_SECRET` env vars — no longer needed.

### What gets added

- **A static web page** (HTML/JS) with a record button using the
  browser's `MediaRecorder` API, e.g.:

  ```js
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  const chunks = [];
  recorder.ondataavailable = (e) => chunks.push(e.data);
  recorder.onstop = async () => {
    const blob = new Blob(chunks, { type: "audio/webm" });
    await fetch("https://<your-endpoint>/record", {
      method: "POST",
      headers: { "Content-Type": "audio/webm" },
      body: blob,
    });
  };
  ```

  This can be served as a static val on Val Town itself, a simple static
  site (S3, Azure Static Web Apps, GitHub Pages), or embedded in an
  existing internal tool.

- **A new, simpler endpoint** (e.g. `/record`) that does roughly what the
  existing raw-bytes branch of `POST /` already does — accept audio bytes
  directly, transcribe, classify, insert into `intents` — but without any
  Slack event envelope to unwrap. This is actually less code than the
  Slack path: no signature verification, no retry deduplication, no
  fire-and-forget dispatch needed (the browser is already waiting for a
  response, so the whole pipeline can run synchronously in one request —
  no 3-second ack constraint the way Slack has).

- **Authentication/authorization for the page itself.** Slack already
  handles "who is allowed to post here" via workspace membership and
  channel access. A standalone web page needs its own answer to that — at
  minimum a shared secret or login gate, otherwise anyone with the URL
  could submit audio. Val Town's own `oauth` skill/pattern (gating routes
  behind a Val Town login) is one option if the users already have Val
  Town accounts; otherwise a simple app-level password, an existing SSO
  provider, or your own auth system are the usual choices.

- **Speaker identification changes shape.** Right now the model guesses
  the speaker only if they say their name out loud. A web app with actual
  user accounts could instead pass the logged-in user's identity directly
  as a parameter — more reliable than voice-based name detection, and
  removes the need for the `ai_users` guessing logic entirely for this
  trigger path (though you'd keep `ai_users` if Slack audio is still also
  a supported input alongside the web app).

### Net effect

This is actually a **simplification** relative to the Slack integration —
Slack's webhook contract (signature verification, 3-second ack, retry
deduplication, fire-and-forget dispatch) is the most complex part of the
current val, and none of it is needed for a page that's already waiting
synchronously for its own upload to finish. The tradeoff is you take on
building and hosting the recording UI and its access control yourself,
instead of relying on a client (Slack) your users likely already have
installed.

---

## Known pitfalls we actually hit

These cost real debugging time building this the first time — checking
them up front will save you that time on a fresh setup.

1. **Socket Mode silently swallows all events.** See step 3c. Symptom:
   URL verification succeeds (green checkmark), but zero events ever
   reach the val, and the val's logs show no Slack traffic at all.

2. **Unpinned `deno.land/x/postgres` fails to import on Val Town.**
   `import { Client } from "https://deno.land/x/postgres/mod.ts"` (no
   version pin) resolves to a version whose internals import a bare
   `@std/fmt/colors` specifier that Val Town's Deno runtime can't
   resolve, crashing on every request with `ERR_MODULE_NOT_FOUND`. Fix:
   use `jsr:@db/postgres@^0.19.5` instead (already what's in
   [`lib/db.ts`](valtown_slack_val/lib/db.ts)) — this is the JSR-published
   continuation of the same library and is what Val Town's own current
   database guides use.

3. **AWS RDS + Deno TLS = silent plaintext fallback, then rejection.**
   If your database is RDS, its certificate chains to Amazon's own CA,
   which isn't in Deno's default trust store. Deno's TLS client (unlike
   Node's) has no "encrypt but don't verify" mode — it tries full
   verification, fails, and *silently* retries in plaintext, which RDS
   then refuses with `no pg_hba.conf entry ... no encryption`. Fix
   (already applied in `lib/db.ts`): fetch RDS's public CA bundle from
   `https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem`
   and pass it via the `tls.caCertificates` option, giving real verified
   TLS. **If your database is Neon, Supabase, or another provider with a
   publicly-trusted certificate, you don't need this** — a plain
   `new Client(Deno.env.get("DATABASE_URL"))` will just work; simplify
   `lib/db.ts` accordingly. This is one of the reasons **Neon (step 1) is
   the recommended free option** over RDS for a demo/test setup — you
   avoid this pitfall entirely rather than working around it.

4. **`BigInt` isn't JSON-serializable.** Postgres `BIGINT` columns
   (like `intent_id`) decode to a JS `BigInt` in deno-postgres, and
   `JSON.stringify`/`c.json()` throws on a raw `BigInt`. Already handled
   in `main.tsx` (`String(intentId)` before it goes in a response), but
   worth knowing if you extend the val to return other bigint columns.

5. **Slack's bot-event picker UI can show an empty search with no
   results**, even when the request URL is correctly verified. If this
   happens, edit the **App Manifest** directly instead of fighting the
   search box (see step 3d).

6. **Private channels are invisible to the bot until invited** — not a
   permissions error, a "this channel doesn't exist" error
   (`channel_not_found`) that looks identical to a wrong channel ID.
   Always `/invite` the bot first.

---

## Deploying a Next.js frontend on Vercel (proof of concept)

This is the first step toward the
[custom web UI](#alternative-to-slack-a-web-app-that-records-audio-directly)
described above — a record-and-upload page that could eventually replace
Slack as the trigger. What's covered here is just the bare hosting/domain
setup (a default Next.js starter page, live on your own domain); no audio
recording or pipeline logic yet.

Lives in this repo at `web/`, a sibling directory to `scripts/`.

### 1. Create a Vercel account

Go to **https://vercel.com/signup** and sign up (GitHub/GitLab/Bitbucket/
email — no card required for the free Hobby tier).

### 2. Install the Vercel CLI

```bash
npm install -g vercel
```

Verify it installed:

```bash
vercel --version
```

(An `EBADENGINE` warning about Node version compatibility during install
is harmless — the CLI runs fine on newer Node versions than its
`package.json` currently lists as officially tested.)

### 3. Scaffold a barebones Next.js app

From the repo root:

```bash
npx create-next-app@latest web --typescript --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm
```

This creates a standard Next.js starter (default homepage, TypeScript,
Tailwind, App Router) at `web/`. Verify it builds:

```bash
cd web
npm run build
```

### 4. Log in to the Vercel CLI

```bash
vercel login
```

Enter your email, then click the verification link Vercel sends —
authenticates the CLI to your account from step 1.

### 5. Deploy

From `web/`:

```bash
vercel
```

First run asks a few setup questions — accept the defaults for a POC
(set up and deploy the current directory, link to a new project). Vercel
builds it and returns a live preview URL immediately
(`https://web-xxxxx.vercel.app`).

To promote to production:

```bash
vercel --prod
```

### 6. Map a custom domain

1. **https://vercel.com/dashboard** → your project → **Settings →
   Domains**.
2. Type your domain (e.g. `app.yourdomain.com`, or a bare
   `yourdomain.com`) → **Add**.
3. Vercel shows the exact DNS record to create:
   - **Subdomain** (`app.yourdomain.com`): a **CNAME** record →
     `cname.vercel-dns.com`
   - **Apex/root domain** (`yourdomain.com`): an **A** record →
     `76.76.21.21` (apex domains can't use CNAME per DNS spec)
4. Add that record wherever your domain's DNS is managed (GoDaddy,
   Namecheap, Cloudflare, Route 53, etc.).
5. Back on Vercel's Domains page, wait for **Valid Configuration**
   (usually a few minutes; DNS propagation can occasionally take longer).
   SSL is provisioned automatically once verified — no separate step.

### What comes next (not built yet)

Turning this into the actual record-and-upload page described in
[Alternative to Slack](#alternative-to-slack-a-web-app-that-records-audio-directly)
means adding: a record button using the browser's `MediaRecorder` API, an
API route (or direct client-side `fetch`) that POSTs the audio to the val
(or wherever the transcription/classification logic ends up living), and
some form of auth so the page isn't open to anyone with the URL. None of
that exists in the `web/` scaffold yet — this section only covers getting
a bare app live on a real domain.

---

## File reference

| File | Purpose |
|---|---|
| `intent_schema.sql` | `categories`, `ai_users`, `intents` — the queue itself |
| `schema.sql` | Example `Inventory` category schema (`lots`, `laptop_items`, `inventory_events`, `inventory_update_review`) — replace with your own |
| `process_inventory_intents.py` | Drains pending `Inventory` intents → generates SQL → validates → executes |
| `.env` / `.env.example` | Config for the Python worker only (`DATABASE_URL`, `INVENTORY_TABLES`, `ANTHROPIC_API_KEY`) |
| `requirements.txt` | Python deps (`python-dotenv`, `anthropic`, `psycopg`) |
| `valtown_slack_val/main.tsx` | The val's HTTP router (`/`, `/events`, `/process`) |
| `valtown_slack_val/lib/slack-utils.ts` | Slack request signature verification |
| `valtown_slack_val/lib/transcribe.ts` | Deepgram audio transcription |
| `valtown_slack_val/lib/classify.ts` | Claude classification (category + understood intent + speaker + confidence) |
| `valtown_slack_val/lib/db.ts` | Postgres access from the val (category/user lookups, intent insert, idempotency check) |
| `inventory_updates.log` | Append-only log of every `process_inventory_intents.py` run |
| `../web/` | Bare Next.js app deployed to Vercel (sibling directory to `scripts/`) — proof-of-concept hosting only; no pipeline logic yet, see [Deploying a Next.js frontend on Vercel](#deploying-a-nextjs-frontend-on-vercel-proof-of-concept) |
