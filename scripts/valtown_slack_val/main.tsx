// Slack -> transcription -> classification -> intents table, triggered by
// Slack's Events API webhook in real time (no polling).
//
// Multi-tenant: this val serves every tenant's Slack workspace. /events
// resolves WHICH tenant an incoming request belongs to by matching its HMAC
// signature against every tenant's stored signing_secret (tenant_slack_apps
// table) - see lib/slack-utils.ts's resolveSlackRequestTenant. That
// tenantId (and the matched tenant's own bot token) then flows through
// /process into every database call, so each tenant's categories, users,
// and intents stay fully separate. A single-tenant deployment is just the
// n=1 case of this - nothing here assumes more than one tenant exists.
//
// Routes:
//   POST /              (unchanged) - raw audio-bytes / audioUrl transcription
//                          endpoint, also callable directly for ad-hoc use.
//                          Not tenant-scoped: it's a stateless transcription
//                          utility, doesn't touch the database.
//   POST /events         - Slack Events API webhook target. Resolves the
//                          request's tenant, acks Slack within its 3s
//                          timeout, and fires an unawaited call to /process
//                          for the actual work (fire-and-forget pattern -
//                          Val Town has no native background-task
//                          primitive).
//   POST /process        - internal only (guarded by X-Internal-Secret).
//                          Downloads the audio, transcribes it, classifies
//                          it, and inserts into `intents` for the resolved
//                          tenant.
//
// Required env vars (Val Town -> Environment Variables):
//   DEEPGRAM_API_KEY          - from console.deepgram.com
//   TRANSCRIBE_SHARED_SECRET  - any random string; guards POST /
//   INTERNAL_SECRET           - any random string; guards the /events ->
//                                /process handoff. NOT a Slack signing
//                                secret (those now live per-tenant in the
//                                database) - generate a fresh random value
//                                for this one, e.g.
//                                `openssl rand -hex 32`.
//   WEB_RECORD_SECRET         - any random string; guards POST /web-record,
//                                the web app's recorder endpoint (see
//                                web/app/api/intents/record/route.ts). A
//                                separate secret from INTERNAL_SECRET since
//                                it's held by a different caller (the
//                                Next.js app, not this val calling itself).
//   ANTHROPIC_API_KEY         - from console.anthropic.com
//   DATABASE_URL              - Postgres connection string
//
// Per-tenant Slack credentials (signing secret, bot token) are NOT env
// vars - they live in the tenant_slack_apps table, one row per tenant. See
// migrate_to_multitenant.sql for how the first ("default") tenant was
// seeded from what used to be the SLACK_SIGNING_SECRET / SLACK_BOT_TOKEN
// env vars, and its "provisioning a new tenant" section for adding more.

import { Hono } from "npm:hono@4.6.14";
import { transcribeAudioBytes, transcribeAudioUrl } from "./lib/transcribe.ts";
import { resolveSlackRequestTenant } from "./lib/slack-utils.ts";
import { classifyTranscript } from "./lib/classify.ts";
import {
  insertIntent,
  intentExistsForSource,
  loadCategoryUserMaps,
  loadTenantSlackApps,
} from "./lib/db.ts";

const app = new Hono();

// --- POST / : raw transcription endpoint -------------------------

app.post("/", async (c) => {
  const expectedSecret = Deno.env.get("TRANSCRIBE_SHARED_SECRET");
  const providedSecret = c.req.header("x-transcribe-secret");
  if (!expectedSecret || providedSecret !== expectedSecret) {
    return c.json({ error: "unauthorized" }, 401);
  }

  const contentType = c.req.header("content-type") || "";
  const reqUrl = new URL(c.req.url);
  const model = reqUrl.searchParams.get("model") || "nova-2";
  const language = reqUrl.searchParams.get("language") || undefined;

  try {
    if (contentType.includes("application/json")) {
      const body = await c.req.json();
      if (!body.audioUrl) {
        return c.json({ error: "audioUrl is required" }, 400);
      }
      const result = await transcribeAudioUrl(body.audioUrl, body.audioAuthHeader || "", {
        model: body.model || model,
        language: body.language || language,
      });
      return c.json(result);
    }

    const audioBytes = await c.req.arrayBuffer();
    if (!audioBytes || audioBytes.byteLength === 0) {
      return c.json({ error: "no audio data received" }, 400);
    }
    const result = await transcribeAudioBytes(audioBytes, contentType || "audio/mp4", { model, language });
    return c.json(result);
  } catch (err) {
    return c.json({ error: `failed to read audio input: ${String(err)}` }, 400);
  }
});

// --- POST /web-record : web app recorder endpoint ---------------------------
//
// Used by the Next.js app's Intent Analysis module (a browser MediaRecorder
// button) - takes raw audio bytes + a tenantId directly in one synchronous
// request/response, no fire-and-forget dance needed (unlike /events -
// there's no 3-second Slack ack window here; the browser is already
// waiting on this response). Transcribes, classifies, and inserts into
// `intents` for the given tenant, then returns the new row so the web UI
// can show it immediately without waiting for the next poll.

app.post("/web-record", async (c) => {
  const providedSecret = c.req.header("x-web-record-secret");
  const expectedSecret = Deno.env.get("WEB_RECORD_SECRET");
  if (!expectedSecret || providedSecret !== expectedSecret) {
    return c.json({ error: "unauthorized" }, 401);
  }

  const tenantIdHeader = c.req.header("x-tenant-id");
  const tenantId = tenantIdHeader ? Number(tenantIdHeader) : NaN;
  if (!Number.isInteger(tenantId)) {
    return c.json({ error: "x-tenant-id header is required and must be an integer" }, 400);
  }

  const contentType = c.req.header("content-type") || "audio/webm";
  const audioBytes = await c.req.arrayBuffer();
  if (!audioBytes || audioBytes.byteLength === 0) {
    return c.json({ error: "no audio data received" }, 400);
  }

  try {
    const { transcript, languageUsed } = await transcribeAudioBytes(audioBytes, contentType);
    if (!transcript.trim()) {
      return c.json({ error: "no transcribable speech detected" }, 422);
    }

    const { categoryIds, userIds } = await loadCategoryUserMaps(tenantId);
    const categoryNames = Object.keys(categoryIds);
    const userNames = Object.keys(userIds);

    const classification = await classifyTranscript(transcript, categoryNames, userNames);

    const source = `web-record:${tenantId}:${Date.now()}`;
    const intentId = await insertIntent({
      tenantId,
      rawText: transcript,
      userId: userIds[classification.user_name] ?? userIds["Not Identified"],
      understoodIntent: classification.understood_intent,
      categoryId: categoryIds[classification.category],
      confidenceScore: classification.confidence_score,
      source,
    });

    console.log(
      `[WebRecord] Queued intent_id=${intentId} tenant_id=${tenantId} category=${classification.category} ` +
        `language=${languageUsed}`,
    );

    return c.json({
      intentId: String(intentId), // bigint - stringify, same reason as elsewhere in this file
      rawText: transcript,
      understoodIntent: classification.understood_intent,
      category: classification.category,
      userName: classification.user_name,
      confidenceScore: classification.confidence_score,
    });
  } catch (err) {
    console.error(`[WebRecord] Failed for tenant_id=${tenantId}:`, err);
    return c.json({ error: String(err) }, 500);
  }
});

// --- POST /events : Slack Events API webhook target -------------------------

app.post("/events", async (c) => {
  const rawBody = await c.req.text();

  let payload: any;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    console.warn("[Events] Rejected malformed JSON");
    return c.text("Invalid JSON", 400);
  }

  // Slack sends this once, when the Event Subscriptions URL is first saved
  // for EACH tenant's Slack app. Must be answered before signature
  // verification / tenant resolution is even possible, since a brand new
  // tenant's signing secret may not be in tenant_slack_apps yet at that
  // exact moment (or the app is still being set up).
  if (payload.type === "url_verification") {
    return typeof payload.challenge === "string"
      ? c.text(payload.challenge)
      : c.text("Invalid challenge", 400);
  }

  if (payload.type !== "event_callback") {
    console.warn("[Events] Rejected non-event_callback request");
    return c.text("Unauthorized", 401);
  }

  const tenantSlackApps = await loadTenantSlackApps();
  const tenantId = await resolveSlackRequestTenant({
    request: c.req.raw,
    rawBody,
    candidates: tenantSlackApps.map((t) => ({ tenantId: t.tenantId, signingSecret: t.signingSecret })),
  });

  if (tenantId === null) {
    console.warn("[Events] Rejected request - no tenant's signing secret matched");
    return c.text("Unauthorized", 401);
  }

  // Slack retries delivery on slow/missing acks. Retried deliveries are
  // duplicates of an event we've already dispatched - ignore them here.
  // (intentExistsForSource in /process is the second, durable line of
  // defense in case a retry arrives after this instance already returned.)
  const retryNum = c.req.header("X-Slack-Retry-Num");
  if (retryNum) {
    console.log(`[Events] Ignoring Slack retry #${retryNum} (tenant_id=${tenantId})`);
    return c.text("OK");
  }

  const event = payload.event;
  if (!event?.type) return c.text("Invalid event", 400);

  // Only act on messages that actually carry file attachments - audio
  // clips arrive as a `message` event with a `files` array, not a
  // dedicated `file_shared` event when posted directly into a channel.
  const audioFiles = (event.files || []).filter((f: any) =>
    typeof f?.mimetype === "string" && f.mimetype.startsWith("audio/")
  );
  if (event.type !== "message" || audioFiles.length === 0) {
    return c.text("OK");
  }

  console.log(`[Events] Dispatching ${audioFiles.length} audio file(s) to /process (tenant_id=${tenantId})`);
  // Fire-and-forget: do NOT await. Val Town has no background-task
  // primitive, so this unawaited fetch to our own /process route is how we
  // keep working after acking Slack within its 3s window.
  fetch(new URL("/process", c.req.url).toString(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Secret": Deno.env.get("INTERNAL_SECRET") ?? "",
    },
    body: JSON.stringify({ tenantId, event, audioFiles }),
  }).catch((err) => console.error("[Events] Failed to dispatch /process:", err));

  return c.text("OK");
});

// --- POST /process : internal - transcribe, classify, insert ---------------

app.post("/process", async (c) => {
  const internalSecret = c.req.header("X-Internal-Secret");
  const expectedSecret = Deno.env.get("INTERNAL_SECRET");
  if (!expectedSecret || internalSecret !== expectedSecret) {
    return c.text("Unauthorized", 401);
  }

  const { tenantId, event, audioFiles } = await c.req.json();
  if (typeof tenantId !== "number") {
    return c.json({ error: "tenantId is required" }, 400);
  }

  // Look up this tenant's own bot token to download the audio file - each
  // tenant's Slack app has its own token, so this can't be a shared env var.
  const tenantSlackApps = await loadTenantSlackApps();
  const tenantApp = tenantSlackApps.find((t) => t.tenantId === tenantId);
  if (!tenantApp) {
    console.error(`[Process] No tenant_slack_apps row for tenant_id=${tenantId}`);
    return c.text("Unknown tenant", 400);
  }

  const { categoryIds, userIds } = await loadCategoryUserMaps(tenantId);
  const categoryNames = Object.keys(categoryIds);
  const userNames = Object.keys(userIds);

  const results = [];
  for (const file of audioFiles) {
    const source = `slack-event:${event.channel}:${event.ts}:${file.id}`;

    // Idempotency guard: if this exact file was already processed (e.g. a
    // retry that slipped past the X-Slack-Retry-Num check, or a duplicate
    // dispatch), skip it rather than inserting a second intent row.
    if (await intentExistsForSource(tenantId, source)) {
      console.log(`[Process] Skipping already-processed ${source} (tenant_id=${tenantId})`);
      continue;
    }

    try {
      const { transcript, languageUsed } = await transcribeAudioUrl(
        file.url_private,
        `Bearer ${tenantApp.botToken}`,
      );
      if (!transcript.trim()) {
        console.log(
          `[Process] Empty transcript for ${source} (tenant_id=${tenantId}) even after auto-detect + ` +
            `Urdu fallback - no transcribable speech detected, or an unsupported language. Skipping.`,
        );
        continue;
      }

      const classification = await classifyTranscript(transcript, categoryNames, userNames);

      const intentId = await insertIntent({
        tenantId,
        rawText: transcript,
        userId: userIds[classification.user_name] ?? userIds["Not Identified"],
        understoodIntent: classification.understood_intent,
        categoryId: categoryIds[classification.category],
        confidenceScore: classification.confidence_score,
        source,
      });

      console.log(
        `[Process] Queued intent_id=${intentId} tenant_id=${tenantId} category=${classification.category} ` +
          `user=${classification.user_name} confidence=${classification.confidence_score} ` +
          `language=${languageUsed}`,
      );
      // intentId comes back from Postgres as a bigint; JSON.stringify can't
      // serialize BigInt, so stringify it explicitly for the response body.
      results.push({ source, intentId: String(intentId), ok: true });
    } catch (err) {
      console.error(`[Process] Failed for ${source} (tenant_id=${tenantId}):`, err);
      results.push({ source, ok: false, error: String(err) });
    }
  }

  return c.json({ results });
});

export default app.fetch;
