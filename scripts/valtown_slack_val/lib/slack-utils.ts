// Slack Events API request verification (HMAC-SHA256 v0 signing scheme).
// Pattern follows Val Town's own templates/ai-slackbot reference val.
//
// Multi-tenant: a shared val serves every tenant's Slack app, so there is
// no single correct signing secret to check against - instead, the caller
// passes every tenant's stored signing_secret (from tenant_slack_apps) and
// this function tries each one's HMAC in turn, returning whichever
// tenant_id matched (or null if none did). This is how /events establishes
// "which tenant does this request belong to" - the ONLY place tenant_id
// gets derived from untrusted input, and only after a successful HMAC
// verification, so a forged request can never claim another tenant's id.

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

async function computeSignature(signingSecret: string, timestamp: string, rawBody: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(signingSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`v0:${timestamp}:${rawBody}`),
  );
  const hmacHex = Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return `v0=${hmacHex}`;
}

export interface SlackAppCandidate {
  tenantId: number;
  signingSecret: string;
}

/**
 * Verify an incoming Slack request against every candidate tenant's signing
 * secret. Returns the matching tenantId, or null if no candidate's secret
 * produces a valid signature (or the request is malformed/stale).
 */
export async function resolveSlackRequestTenant({
  request,
  rawBody,
  candidates,
}: {
  request: Request;
  rawBody: string;
  candidates: SlackAppCandidate[];
}): Promise<number | null> {
  const timestamp = request.headers.get("X-Slack-Request-Timestamp");
  const slackSignature = request.headers.get("X-Slack-Signature");

  if (!timestamp || !slackSignature || candidates.length === 0) return null;

  const timestampSeconds = Number(timestamp);
  if (
    !Number.isFinite(timestampSeconds) ||
    Math.abs(Date.now() / 1000 - timestampSeconds) > 60 * 5
  ) {
    // Reject stale requests - protects against replay attacks. Checked
    // once, before trying any candidate, since it doesn't depend on which
    // tenant's secret we're about to try.
    return null;
  }

  for (const candidate of candidates) {
    const expected = await computeSignature(candidate.signingSecret, timestamp, rawBody);
    if (constantTimeEqual(expected, slackSignature)) {
      return candidate.tenantId;
    }
  }

  return null;
}
