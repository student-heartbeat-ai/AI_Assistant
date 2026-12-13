// Safepay client. Server only: it holds the secret key.

import Safepay from "@sfpy/node-core";

export const SAFEPAY_ENV = process.env.SAFEPAY_ENVIRONMENT === "production" ? "production" : "sandbox";

/** Anything but production is a test: the pages say so and show test card details. */
export const TEST_MODE = SAFEPAY_ENV !== "production";

export function getSafepay() {
  const secretKey = process.env.SAFEPAY_SECRET_KEY;
  if (!secretKey) throw new Error("SAFEPAY_SECRET_KEY is not configured");
  return new Safepay(secretKey, {
    authType: "secret",
    // Must include https:// or every request fails.
    host: SAFEPAY_ENV === "production" ? "https://api.getsafepay.com" : "https://sandbox.api.getsafepay.com",
  });
}

/** True only when Safepay itself says the payment has completed. */
export async function isPaid(tracker: string): Promise<boolean> {
  const payment = await getSafepay().reporter.payments.fetch(tracker);
  // The reporter API puts the tracker's fields directly on `data`, unlike session setup.
  return payment?.data?.state === "TRACKER_ENDED";
}
