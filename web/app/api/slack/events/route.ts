// POST /api/slack/events - Slack Events API webhook for every tenant.
// Slack needs an answer within 3s, so audio is processed in after(), which
// runs once the response has been sent.

import { after } from "next/server";
import { intentExistsForSource, loadTenantSlackApps } from "@/lib/pipeline/db";
import { processAudio } from "@/lib/pipeline/process";
import { resolveSlackRequestTenant } from "@/lib/pipeline/slack";
import { transcribeAudioUrl } from "@/lib/pipeline/transcribe";

export const maxDuration = 60;

interface SlackFile {
  id: string;
  mimetype?: string;
  url_private: string;
}

export async function POST(request: Request) {
  const rawBody = await request.text();

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  // Sent when a tenant first saves the URL, possibly before its signing
  // secret is stored, so it's answered without verification.
  if (payload?.type === "url_verification") {
    return typeof payload.challenge === "string"
      ? new Response(payload.challenge)
      : new Response("Invalid challenge", { status: 400 });
  }
  if (payload?.type !== "event_callback") return new Response("Unauthorized", { status: 401 });

  const apps = await loadTenantSlackApps();
  const tenantId = resolveSlackRequestTenant(request.headers, rawBody, apps);
  const app = apps.find((a) => a.tenantId === tenantId);
  if (!app) return new Response("Unauthorized", { status: 401 });

  // Retries are duplicates of an event already accepted.
  if (request.headers.get("x-slack-retry-num")) return new Response("OK");

  const event = payload.event;
  const files: SlackFile[] = (event?.files ?? []).filter((f: SlackFile) => f?.mimetype?.startsWith("audio/"));
  if (event?.type !== "message" || files.length === 0) return new Response("OK");

  after(async () => {
    for (const file of files) {
      const source = `slack-event:${event.channel}:${event.ts}:${file.id}`;
      try {
        if (await intentExistsForSource(app.tenantId, source)) continue;
        const result = await processAudio({
          tenantId: app.tenantId,
          source,
          transcribe: (deepgramApiKey) =>
            transcribeAudioUrl(file.url_private, `Bearer ${app.botToken}`, { deepgramApiKey }),
        });
        if (!result) console.log(`[Slack] No transcribable speech in ${source}`);
      } catch (err) {
        console.error(`[Slack] Failed for ${source}:`, err);
      }
    }
  });

  return new Response("OK");
}
