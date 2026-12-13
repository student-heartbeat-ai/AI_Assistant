---
name: safepay-payments
description: Add Safepay hosted checkout (PKR card payments) to a Pakistani website in this repository. First reviews the site for pricing plans and refund policy, recommends and adds what is missing. Requires the user to be logged in to the Safepay dashboard. Only for Pakistani businesses. Use when the user wants to accept payments with Safepay, or add a payment method to a Pakistani website.
argument-hint: "<folder-name>"
---

# Safepay payments for Pakistani websites

Request: `$ARGUMENTS`

Start with the site review, then do the gates in order. If a gate fails, stop and write no payment code.

## First: review the site

Find the site (`sites/<name>` or `web`) and read its pages before asking anything. Report a short table with each item marked present, partial or missing:

- Pricing plans: names, prices in PKR, what each includes, one-time or recurring
- Refund and cancellation policy
- Privacy policy and terms of service
- Contact details a paying customer can reach, and the business name
- A clear description of what the buyer receives and when

Then give **recommendations**, tailored to what this site actually offers:

- **Plans, if missing or unclear:** propose about three (for example a single session, a package and an ongoing plan for coaching), each with what is included and who it suits. Say which to highlight and why. You may suggest a PKR price range, labelled as a suggestion with your reasoning; it is not market research unless you actually checked sources.
- **Refund policy, if missing:** offer two or three options suited to the product (for example full refund if cancelled a set time before a session, credit instead of refund, or refund within a set number of days for unused services), with the trade-off of each, and recommend one.
- **Anything else** that would lose a buyer's trust or block going live.

Ask the user to choose and confirm. Suggestions are not decisions: **publish no price or policy term the user has not approved.** If plans or policies already exist, keep them, and point out gaps or contradictions instead of replacing them.

After approval, add what is missing, in the site's existing design:

- A pricing section (or update the existing plans section) with the approved plans
- `app/refund-policy`, and `app/privacy` and `app/terms` if missing, linked from the footer and near every pay button

The policy drafts are a starting point, not legal advice; say so and suggest a lawyer reviews them. The policy must describe what the business will really do, including how to ask for a refund and how long it takes. Do not state Safepay's fees, settlement or refund timings without checking their current documentation.

The site review and these pages can go ahead even if a payment gate later fails.

## Gate 1: Pakistani business

Ask the user to confirm the site's business is based in Pakistan and will charge in PKR. If not, stop: this skill is only for Pakistani websites. Do not assume it from the domain name or the language.

## Gate 2: Logged in to the Safepay dashboard

1. Ask the user to log in themselves at https://sandbox.api.getsafepay.com/dashboard/login and open the dashboard home. To open it for them: `Start-Process https://sandbox.api.getsafepay.com/dashboard/login`.
2. **Never** ask for, type or store their password or one-time code. Sandbox and live are separate accounts; if they have none, they create it themselves.
3. If browser tools that can see their logged-in browser are available, confirm the dashboard is showing. Otherwise ask them to confirm.
4. They copy the keys from **Developers > API** into `sites/<folder>/.env.local` themselves. Keys must not be pasted into chat, printed or committed. Create the file with empty values if needed, and check git ignores it:
   ```
   SAFEPAY_ENVIRONMENT=sandbox
   SAFEPAY_PUBLIC_KEY=
   SAFEPAY_SECRET_KEY=
   SAFEPAY_WEBHOOK_SECRET=
   ```
5. Prove it, from the site folder:
   ```bash
   node --env-file=.env.local ../../.claude/skills/safepay-payments/check-keys.mjs
   ```
   Only two `OK` lines open the gate. A user's "I'm logged in" alone does not.

## Gate 3: What is being sold

Use the plans approved in the site review: each needs a name, a confirmed price in rupees and a published refund policy. If any of these is still undecided, stop here. Pay buttons are for one-time payments; for recurring plans, say that this skill does not set up automatic billing. Ask what must happen after payment (just a confirmation, or unlock or record something). Recording orders or granting access needs a database, so agree that before building.

## Build

Find the site (`sites/<name>` or `web`), follow its `AGENTS.md`, and back up `app/` to `.backup/<site>-<timestamp>/`.

`npm install @sfpy/node-core`

Safepay's docs and the published package disagree. These were checked against version 0.3.7; read `node_modules/@sfpy/node-core/types` again if the version differs.

```ts
import Safepay from "@sfpy/node-core";

const env = process.env.SAFEPAY_ENVIRONMENT === "production" ? "production" : "sandbox";
const safepay = new Safepay(process.env.SAFEPAY_SECRET_KEY!, {
  authType: "secret",
  // Must include https:// or every request fails.
  host: env === "production" ? "https://api.getsafepay.com" : "https://sandbox.api.getsafepay.com",
});

const session = await safepay.payments.session.setup({
  merchant_api_key: process.env.SAFEPAY_PUBLIC_KEY,
  intent: "CYBERSOURCE",
  mode: "payment",
  currency: "PKR",
  amount: rupees * 100, // lowest unit (paisa); confirm the figure on the sandbox checkout page
  metadata: { source: "website", order_id: orderId },
});
const passport = await safepay.client.passport.create();
const url = safepay.checkout.createCheckoutUrl({
  env,
  tracker: session.data.tracker.token,
  tbt: passport.data,
  source: "hosted",
  redirect_url: `${origin}/payment/success`,
  cancel_url: `${origin}/payment/cancelled`,
});
```

Files:
- `lib/safepay.ts`: the client. Server only.
- `lib/products.ts`: ids, names, prices.
- `app/api/checkout/route.ts`: POST with a product id, returns the checkout URL. **Look up the price on the server**; never take an amount from the browser.
- Pay button on the pricing section, with loading and error states.
- `app/payment/success` and `app/payment/cancelled` pages. Success receives `?tracker=`. Check it on the server with `safepay.reporter.payments.fetch(tracker)`; paid means `data.state === "TRACKER_ENDED"` (not `data.tracker.state`: the session setup response nests the tracker, the reporter response does not). Confirm with a completed sandbox payment that the success page says it was received. Otherwise say the payment is not confirmed. With `cacheComponents`, wrap the part that reads `searchParams` in `<Suspense>`.
- `app/api/safepay/webhook/route.ts`: the authoritative notice. The package has no webhook helper, so verify it yourself:
  - Read the body with `await request.text()` before parsing.
  - HMAC-SHA512 with `SAFEPAY_WEBHOOK_SECRET`, hex, compared to the `x-sfpy-signature` header using `timingSafeEqual`.
  - Reject anything that fails. Safepay's docs are unclear whether the raw body or re-serialized JSON is signed, so confirm with a real sandbox webhook. Never skip verification to make it work.
  - Events are `payment.succeeded` and `payment.failed`. Re-fetch the tracker before acting, and handle repeats safely. Respond within 10 seconds.

## Test in sandbox

`npm run build && npm run lint`, then use the `run-website` skill. Pay with test card `5200 0000 0000 1005` (success) and `5200 0000 0000 1013` (failure), any future expiry and test CVC; more are at https://safepay-docs.netlify.app/developers/safepay/test-cards. Confirm the checkout page shows the right rupee amount.

Webhooks need a public HTTPS address. Deploy with the `deploy-website` skill (ask first), then the user adds the endpoint under **Developers > Endpoints** and puts its shared secret in `.env.local` and in `vercel env add SAFEPAY_WEBHOOK_SECRET production`.

## Going live

Only when the user asks. They need a separate live account with completed verification (start at https://getsafepay.com/dashboard/signup), live keys, a live webhook secret and `SAFEPAY_ENVIRONMENT=production`, set with `vercel env add`. Before switching, check again that prices, contact details, and the approved refund, privacy and terms pages are live on the site.
