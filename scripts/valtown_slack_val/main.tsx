// Slack -> transcription -> classification -> intents table, triggered by
// Slack's Events API webhook in real time (no polling).
//
// Routes:
//   POST /              (unchanged) - raw audio-bytes / audioUrl transcription
//                          endpoint, also callable directly for ad-hoc use.
//   POST /events         - Slack Events API webhook target. Verifies the
//                          request, acks Slack within its 3s timeout, and
//                          fires an unawaited call to /process for the
//                          actual work (fire-and-forget pattern - Val Town
//                          has no native background-task primitive).
//   POST /process        - internal only (guarded by X-Internal-Secret).
//                          Downloads the audio, transcribes it, classifies
//                          it, and inserts into `intents`.
//
// Required env vars (Val Town -> Environment Variables):
//   DEEPGRAM_API_KEY          - from console.deepgram.com
//   TRANSCRIBE_SHARED_SECRET  - any random string; guards POST /
//   SLACK_SIGNING_SECRET      - from the Slack app's Basic Information page
//   SLACK_BOT_TOKEN           - from the Slack app's OAuth & Permissions page
//   ANTHROPIC_API_KEY         - from console.anthropic.com
//   DATABASE_URL              - Postgres connection string

import { Hono } from "npm:hono@4.6.14";
import { transcribeAudioUrl } from "./lib/transcribe.ts";
import { isValidSlackRequest } from "./lib/slack-utils.ts";
import { classifyTranscript } from "./lib/classify.ts";
import { insertIntent, intentExistsForSource, loadCategoryUserMaps } from "./lib/db.ts";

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
    const deepgramKey = Deno.env.get("DEEPGRAM_API_KEY");
    if (!deepgramKey) {
      return c.json({ error: "DEEPGRAM_API_KEY is not configured" }, 500);
    }
    const params = new URLSearchParams({ model, smart_format: "true", punctuate: "true" });
    if (language) params.set("language", language);
    const dgRes = await fetch(`https://api.deepgram.com/v1/listen?${params.toString()}`, {
      method: "POST",
      headers: { Authorization: `Token ${deepgramKey}`, "Content-Type": contentType || "audio/mp4" },
      body: audioBytes,
    });
    if (!dgRes.ok) {
      const errText = await dgRes.text();
      return c.json({ error: `Deepgram error ${dgRes.status}: ${errText}` }, 502);
    }
    const dgJson = await dgRes.json();
    const transcript = dgJson?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "";
    return c.json({ transcript, raw: dgJson });
  } catch (err) {
    return c.json({ error: `failed to read audio input: ${String(err)}` }, 400);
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

  // Slack sends this once, when the Event Subscriptions URL is first saved.
  // Must be answered before signature verification is even possible, since
  // the signing secret may not be wired up yet at that exact moment.
  if (payload.type === "url_verification") {
    return typeof payload.challenge === "string"
      ? c.text(payload.challenge)
      : c.text("Invalid challenge", 400);
  }

  if (payload.type !== "event_callback" || !(await isValidSlackRequest({ request: c.req.raw, rawBody }))) {
    console.warn("[Events] Rejected invalid request");
    return c.text("Unauthorized", 401);
  }

  // Slack retries delivery on slow/missing acks. Retried deliveries are
  // duplicates of an event we've already dispatched - ignore them here.
  // (intentExistsForSource in /process is the second, durable line of
  // defense in case a retry arrives after this instance already returned.)
  const retryNum = c.req.header("X-Slack-Retry-Num");
  if (retryNum) {
    console.log(`[Events] Ignoring Slack retry #${retryNum}`);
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

  console.log(`[Events] Dispatching ${audioFiles.length} audio file(s) to /process`);
  // Fire-and-forget: do NOT await. Val Town has no background-task
  // primitive, so this unawaited fetch to our own /process route is how we
  // keep working after acking Slack within its 3s window.
  fetch(new URL("/process", c.req.url).toString(), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Internal-Secret": Deno.env.get("SLACK_SIGNING_SECRET") ?? "",
    },
    body: JSON.stringify({ event, audioFiles }),
  }).catch((err) => console.error("[Events] Failed to dispatch /process:", err));

  return c.text("OK");
});

// --- POST /process : internal - transcribe, classify, insert ---------------

app.post("/process", async (c) => {
  const internalSecret = c.req.header("X-Internal-Secret");
  const expectedSecret = Deno.env.get("SLACK_SIGNING_SECRET");
  if (!expectedSecret || internalSecret !== expectedSecret) {
    return c.text("Unauthorized", 401);
  }

  const { event, audioFiles } = await c.req.json();
  const slackBotToken = Deno.env.get("SLACK_BOT_TOKEN");
  if (!slackBotToken) {
    console.error("[Process] SLACK_BOT_TOKEN is not configured");
    return c.text("Server misconfigured", 500);
  }

  const { categoryIds, userIds } = await loadCategoryUserMaps();
  const categoryNames = Object.keys(categoryIds);
  const userNames = Object.keys(userIds);

  const results = [];
  for (const file of audioFiles) {
    const source = `slack-event:${event.channel}:${event.ts}:${file.id}`;

    // Idempotency guard: if this exact file was already processed (e.g. a
    // retry that slipped past the X-Slack-Retry-Num check, or a duplicate
    // dispatch), skip it rather than inserting a second intent row.
    if (await intentExistsForSource(source)) {
      console.log(`[Process] Skipping already-processed ${source}`);
      continue;
    }

    try {
      const { transcript } = await transcribeAudioUrl(file.url_private, `Bearer ${slackBotToken}`);
      if (!transcript.trim()) {
        console.log(`[Process] Empty transcript for ${source}, skipping`);
        continue;
      }

      const classification = await classifyTranscript(transcript, categoryNames, userNames);

      const intentId = await insertIntent({
        rawText: transcript,
        userId: userIds[classification.user_name] ?? userIds["Not Identified"],
        understoodIntent: classification.understood_intent,
        categoryId: categoryIds[classification.category],
        confidenceScore: classification.confidence_score,
        source,
      });

      console.log(
        `[Process] Queued intent_id=${intentId} category=${classification.category} ` +
          `user=${classification.user_name} confidence=${classification.confidence_score}`,
      );
      // intentId comes back from Postgres as a bigint; JSON.stringify can't
      // serialize BigInt, so stringify it explicitly for the response body.
      results.push({ source, intentId: String(intentId), ok: true });
    } catch (err) {
      console.error(`[Process] Failed for ${source}:`, err);
      results.push({ source, ok: false, error: String(err) });
    }
  }

  return c.json({ results });
});

export default app.fetch;
