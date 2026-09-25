# Product Plan: Voice-to-Action Automation Platform

**Status:** planning document — nothing in this file beyond what's marked
"✅ Built" has been implemented. Written to be reviewed and revised before
any of it is acted on.

**Relationship to README.md:** `README.md` documents the system as it
exists today — a working, single-tenant, single-category pipeline you can
stand up for one Slack workspace in ~20 minutes. This file is the plan for
turning that into something you can sell to multiple companies. Read
`README.md` first if you haven't; this document assumes it.

---

## 1. The core idea

A general-purpose **front door for voice**: someone speaks in Slack (or
later, a custom web app), and within ~2 seconds that speech becomes a
transcribed, understood, and classified row in a database — ready for a
category-specific worker to act on it.

The validated insight from building the first version: **the hard,
general-purpose part (real-time delivery, transcription, LLM
understanding, safe classification, a durable queue) is reusable across
any use case.** Turning a classified intent into a real action for a
specific business is comparatively small, focused work once that front
door exists. The business value is in owning that front door and selling
implementations/workers on top of it.

---

## 2. What's actually built today (✅)

Verified working via live tests against a real Slack workspace, a real
Postgres database (AWS RDS), and real Deepgram/Anthropic API calls — not
just designed on paper.

| Piece | Status | Where |
|---|---|---|
| Real-time Slack → transcription → classification → Postgres, triggered by Slack's Events API webhook (no polling) | ✅ Live, tested 3× | `valtown_slack_val/` (deployed to Val Town) |
| Category classification into 14 categories + plain-language "understood intent" + speaker guess + confidence score | ✅ Live | `valtown_slack_val/lib/classify.ts` |
| One working category worker: Inventory (transcript → SQL → validated → executed against a real inventory table) | ✅ Tested against a seeded laptop-inventory schema | `process_inventory_intents.py` |
| Safety model for LLM-generated writes: statement-type allowlist, table allowlist, exact-one-row-match enforcement before any UPDATE, per-statement transactions, staging table for anything ambiguous | ✅ Built and reasoned through, not yet stress-tested under real adversarial/messy input | `process_inventory_intents.py`, `inventory_update_review` table |
| Setup documentation for replicating the single-tenant version from scratch | ✅ Written | `README.md` |
| Multi-tenant schema design (tenants, per-tenant/global categories, per-tenant users, tenant-scoped intents), tested against real Postgres in an isolated schema | ✅ Schema only — not wired into any application code yet | `intent_schema_multitenant.sql` |

### Real bugs hit and fixed while building this (worth knowing before building more on top)

These are documented in full in `README.md`'s "Known pitfalls" section;
listed here only as a reminder of what kind of problem class to expect
when extending this:

1. Slack **Socket Mode** silently prevents any Events API delivery, with
   no error — URL verification still succeeds, which is misleading.
2. Unpinned `deno.land/x/postgres` fails to import on Val Town's runtime;
   fixed by switching to `jsr:@db/postgres`.
3. AWS RDS's certificate isn't in Deno's default trust store, and Deno's
   TLS client has no "encrypt but don't verify" mode (unlike Node) — fixed
   by explicitly supplying RDS's public CA bundle.
4. Postgres `BIGINT` decodes to a JS `BigInt`, which isn't
   JSON-serializable — easy to hit again anywhere a raw ID is returned in
   a response body.
5. Slack's own "subscribe to bot events" picker UI can silently show no
   results even when correctly configured — the App Manifest editor is
   the reliable fallback.

---

## 3. What's explicitly NOT built yet

Being precise about this matters more than the built list — this is the
actual gap between "impressive demo" and "sellable product."

| Gap | Why it matters |
|---|---|
| **13 of 14 categories classify correctly but nothing acts on them.** Only `Inventory` has a worker. | A buyer will ask "it understood me — then what happened?" For most categories, the honest answer today is "nothing." |
| **The Inventory worker itself isn't automatic.** `process_inventory_intents.py` has to be run by hand or cron; the val doesn't trigger it. | Even the one working action isn't fully hands-off yet. |
| **No multi-tenancy in application code.** The schema is designed (`intent_schema_multitenant.sql`) but `lib/db.ts`/`main.tsx` have zero concept of "which tenant is this request for." | Can't onboard a second customer without either (a) a fully separate deployment per customer, or (b) this work. |
| **No auth, billing, or admin tooling.** Setup today is you hand-editing SQL and Val Town's env var UI. | Not onboardable by a customer or salesperson without you personally doing the deploy work each time. |
| **No custom trigger UI.** Slack is the only way in today. | Limits the addressable customer base to companies already using Slack, and ties the "record" experience to Slack's UI/UX rather than something you control. |
| **Tested by one person, a handful of times.** No concurrent load, no adversarial/messy transcript testing, no security review. | "Works reliably on live tests" ≠ "battle-tested at scale." Don't oversell the current maturity level. |

---

## 4. The business model decision

Discussed and settled on: a **hybrid services + reusable-platform model**,
not pure SaaS and not pure bespoke consulting.

- **Shared tier**: one multi-tenant deployment (one val/service, one
  database with `tenant_id` isolation), cheaper subscription, faster
  onboarding, data lives alongside other customers' (isolated by
  application-level filtering + optional Postgres Row-Level Security).
- **Dedicated tier**: isolated deployment (own Val Town val or equivalent,
  own database) for customers who want or need full isolation and are
  willing to pay more for it.
- **Same schema shape across both tiers on purpose** (`intent_schema_multitenant.sql`
  gives every table a `tenant_id`, even on a dedicated single-tenant
  database, where it's just a constant) — so a shared-tier customer can be
  upgraded to dedicated later via a data export/import, not a rewrite.
  This migration path is written out as tested SQL in that file already.
- **A custom web UI eventually replaces Slack as the primary trigger** —
  a record button + dashboard you control, rather than being tied to
  Slack's client and audience. Slack likely remains a supported *input
  channel* even after this exists (some customers will want "just post in
  Slack" specifically), not necessarily replaced outright.

### Real costs of this model, named explicitly (from earlier discussion, so they don't get lost)

- You (or someone) are the deploy engineer for every dedicated-tier
  customer and for shared-tier onboarding until self-serve signup exists
  — this doesn't scale itself past the first several customers.
- You own bugs in customer environments (their RDS quirks, their Slack app
  misconfigurations) — need some support/access model for this that
  doesn't require holding their long-term credentials.
- Every customer will want at least one category that actually *does*
  something specific to their business — that's inherently custom work
  per engagement, not something the platform automates away.
- Fixing a bug (like the BigInt or TLS issues already hit once) doesn't
  automatically propagate to every dedicated deployment — needs an update
  mechanism eventually, or deployments will drift.
- IP/ownership terms need deciding explicitly for the "we build it in your
  account" dedicated model — license vs. service engagement vs. what
  happens after the engagement ends.

---

## 5. Cost model (validated, not estimated from nothing)

From live-fetched current pricing (see `README.md`'s "What this costs"
section for the full breakdown and worked example):

- **Deepgram**: ~$0.0043/minute of audio. New accounts get $200 free
  credit automatically.
- **Anthropic (Claude Sonnet 5)**: $2/$10 per million input/output tokens.
- **Worked example**: ≈ **half a cent per voice memo** end-to-end
  (transcription + classification + SQL generation), ≈ $15/month at 100
  memos/day.

This is cheap enough that per-seat or per-message pricing isn't
economically necessary — pricing can be based on value delivered (number
of working categories/workers, tier, support level) rather than raw API
cost pass-through. Worth deciding pricing structure once more of the
"what does it actually do for a customer" gap (Section 3) is closed, since
right now the honest value delivered is "voice input classified into a
queue," not yet "voice input automates your workflow."

---

## 6. Architecture decisions already made, for the next build phase

These were discussed and decided but not yet built. Recorded here so the
reasoning isn't re-litigated later.

### 6a. Multi-tenant data model — ✅ designed, tested, documented

See `intent_schema_multitenant.sql` in full. Summary of the decisions:

- `tenant_id` on every tenant-owned table, including dedicated databases.
- Isolation: single database + `tenant_id` column + app-level filtering
  for the shared tier (not schema-per-tenant). Postgres Row-Level Security
  included as commented-out, ready-to-enable defense-in-depth — **should
  be turned on before the shared tier has real paying customers**, since
  app-level filtering alone fails *open* (a missed `WHERE tenant_id = ?`
  leaks data) whereas RLS fails *closed*.
- Categories: global defaults (`tenant_id IS NULL`) + per-tenant custom
  categories, via partial unique indexes (tested to confirm no name
  collisions across tenants, and correct rejection of duplicate globals).
- `ai_users` (per-tenant employee/speaker roster) has no global concept —
  every tenant's list is entirely their own, seeded with a required
  `'Not Identified'` fallback row per tenant.
- A documented, tested SQL migration path from the current single-tenant
  database to this shape is included in the file itself.

### 6b. Tenant resolution in application code — 📋 designed, not built

Documented in `intent_schema_multitenant.sql` under "How a request
resolves its tenant_id" — not yet implemented in `lib/db.ts`/`main.tsx`.

- **Dedicated tier**: trivial — tenant_id is a constant per deployment.
- **Shared tier**: two realistic approaches were identified:
  - (a) One Slack app per tenant, shared val — resolve tenant_id from
    which tenant's `SLACK_SIGNING_SECRET` matched the incoming request,
    via a new `tenant_slack_apps` mapping table. Best fit for "your own
    Slack app, our shared backend," smallest change to the existing Slack
    integration.
  - (b) Per-tenant API key or logged-in session on the custom web-app
    trigger (once it exists) — the natural long-term answer once Slack
    isn't the only/primary trigger.

**This is real code that needs writing** before the shared tier can serve
more than one tenant — not a config change.

### 6c. Val Town → AWS Lambda / Azure Functions — 📋 documented as an option, not planned as a near-term move

Full comparison in `README.md`. The one finding worth remembering: **the
current fire-and-forget pattern (`/events` fires an unawaited call to
`/process` and returns) does not safely translate to Lambda/Azure
Functions**, since both platforms can freeze execution after a handler
returns. A port would need a queue-mediated two-function design (SQS/
EventBridge or Storage Queue/Service Bus) instead — more robust (built-in
retries) but more infrastructure than Val Town's single-file version.
No urgency to actually do this migration unless a specific customer
requires AWS/Azure-hosted infrastructure for compliance reasons.

### 6d. Slack → custom web app trigger — 🟡 hosting live, feature not built

Full architecture in `README.md`'s "Alternative to Slack" section.
Summary: this is actually a *simplification* of the current val (no
signature verification, no 3-second-ack fire-and-forget dance needed,
since a browser upload can just wait synchronously for its own response)
— the cost is building and hosting the recording UI and its own
auth/access control, which Slack currently provides for free via
workspace membership.

**Update**: a bare Next.js app is now deployed to Vercel at a custom
domain (`ai.umaissiddiqui.com`) — see `../web/`. The actual recording/
upload/auth feature is planned in detail, phase by phase, in
`../web/WEB_APP_PLAN.md` (written as a learning-oriented build plan, not
just a spec) — not yet built. That document supersedes this section for
implementation detail; this section remains the business-level summary.

---

## 7. Proposed build order

This is a proposal for review, not a commitment — revise before acting on
it.

1. **Wire up one more category worker end-to-end** (e.g. `Reminder` or
   `To Do` — likely the simplest schema, no fuzzy-matching complexity like
   Inventory required) to prove the "add a category → add a worker →
   it does something" pattern actually generalizes, before investing in
   multi-tenancy or a UI around a platform that still only really does one
   thing. This directly closes the biggest gap named in Section 3.

2. **Automate the Inventory worker's trigger** (have the val call it, or
   the equivalent logic ported into the val, after inserting an Inventory
   intent — instead of manual/cron `process_inventory_intents.py` runs) so
   at least one category is fully hands-off end-to-end, matching what a
   demo/pitch would imply "automatic" means.

3. **Build tenant resolution into the application code** (Section 6b),
   targeting the shared tier first since it's the cheaper/faster-to-onboard
   option and the one more likely to get an early second customer. Migrate
   the current single-tenant database into the multi-tenant shape using
   the tested migration steps in `intent_schema_multitenant.sql`.

4. **Stand up a second, real, unrelated tenant** (a friendly test customer,
   or a second use case of your own) on the shared tier to prove isolation
   and the onboarding process actually work before selling to anyone real.

5. **Build the custom web UI's recording feature** (record button + a
   dashboard to see/manage queued and processed intents) — both as a
   nicer trigger than Slack and as the thing an actual customer-facing
   product needs to look like something other than a database and a
   README. Hosting for this is already live (`../web/`, deployed to
   Vercel on a custom domain); the actual feature is planned phase-by-
   phase in `../web/WEB_APP_PLAN.md` and not yet built.

6. **Only then**: pricing, contracts/IP terms for the dedicated tier,
   auth/billing, and actually selling to a first real paying customer.

Each of these is independently useful even if the ones after it stall —
none of them are wasted work if priorities change.

---

## 8. Open questions for review

Flagging explicitly rather than deciding unilaterally:

- **Pricing structure**: per-tenant flat subscription? Per-category-worker
  pricing (pay for what automations you actually use)? Usage-based on top
  of a base fee? Not yet decided — probably premature before Section 7
  step 1 is done and there's more than one working automation to price.
- **Support model for dedicated-tier customers**: how do you get
  visibility into their deployment (logs, errors) without holding
  long-term access to their Val Town account/secrets indefinitely?
- **IP/contract terms**: for the "we build it in your account" dedicated
  model, what exactly is being sold — a license to the code, a service
  engagement with no ongoing rights, something else? Affects what stops a
  customer from just keeping the code after one engagement.
- **How many categories are worth building workers for before selling**,
  versus selling based on "we'll build your specific category's worker as
  part of onboarding"? The latter is more services-like (higher margin
  per deal, less scalable); the former is more product-like (needs more
  upfront investment before any revenue).
