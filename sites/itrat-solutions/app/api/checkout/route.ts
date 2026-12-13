// POST { planId, lang } -> { url } of Safepay's hosted checkout. The price is looked
// up here; an amount sent by the browser is never used.

import { randomUUID } from "crypto";
import { localize, toLang } from "@/lib/i18n";
import { getSafepay, SAFEPAY_ENV } from "@/lib/safepay";
import { PLANS } from "@/lib/site";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const plan = PLANS.find((p) => p.id === body?.planId);
  if (!plan) return Response.json({ error: "Unknown plan" }, { status: 400 });

  try {
    const safepay = getSafepay();
    const session = await safepay.payments.session.setup({
      merchant_api_key: process.env.SAFEPAY_PUBLIC_KEY,
      intent: "CYBERSOURCE",
      mode: "payment",
      currency: "PKR",
      amount: plan.price * 100, // paisa
      metadata: { source: "website", order_id: `${plan.id}-${randomUUID()}` },
    });
    const passport = await safepay.client.passport.create();
    const origin = new URL(request.url).origin;
    const lang = toLang(String(body?.lang));
    const url = safepay.checkout.createCheckoutUrl({
      env: SAFEPAY_ENV,
      tracker: session.data.tracker.token,
      tbt: passport.data,
      source: "hosted",
      redirect_url: `${origin}${localize(lang, "/payment/success")}`,
      cancel_url: `${origin}${localize(lang, "/payment/cancelled")}`,
    });
    return Response.json({ url });
  } catch (err) {
    console.error("[Checkout] Failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "Could not start the payment" }, { status: 502 });
  }
}
