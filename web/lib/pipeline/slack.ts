// Slack request verification (HMAC-SHA256 v0). Every tenant has its own
// signing secret, so we try each; the match is what identifies the tenant -
// the only place a tenant id is derived from an untrusted request.

import { createHmac, timingSafeEqual } from "crypto";

export function resolveSlackRequestTenant(
  headers: Headers,
  rawBody: string,
  candidates: { tenantId: number; signingSecret: string }[],
): number | null {
  const timestamp = headers.get("x-slack-request-timestamp");
  const signature = headers.get("x-slack-signature");
  if (!timestamp || !signature) return null;

  // Reject stale requests (replay protection). NaN fails this check too.
  if (!(Math.abs(Date.now() / 1000 - Number(timestamp)) <= 60 * 5)) return null;

  const received = Buffer.from(signature);
  for (const { tenantId, signingSecret } of candidates) {
    const expected = Buffer.from(
      "v0=" + createHmac("sha256", signingSecret).update(`v0:${timestamp}:${rawBody}`).digest("hex"),
    );
    if (expected.length === received.length && timingSafeEqual(expected, received)) return tenantId;
  }
  return null;
}
