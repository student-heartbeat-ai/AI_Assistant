// Safepay webhook. Rejects anything without a valid HMAC-SHA512 signature, then
// confirms the payment with Safepay. The site has no database, so the result is
// logged; the Safepay dashboard is the record of payments.

import { createHmac, timingSafeEqual } from "crypto";
import { isPaid } from "@/lib/safepay";

function validSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.SAFEPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = Buffer.from(createHmac("sha512", secret).update(rawBody).digest("hex"));
  const received = Buffer.from(signature);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function POST(request: Request) {
  const rawBody = await request.text();
  if (!validSignature(rawBody, request.headers.get("x-sfpy-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const tracker = event?.data?.tracker?.token ?? event?.data?.tracker;
  const paid = typeof tracker === "string" && (await isPaid(tracker).catch(() => false));
  console.log(`[Safepay] ${event?.type} tracker=${tracker} confirmed_paid=${paid}`);
  return new Response("OK");
}
