// POST /api/intents/record - receives an audio blob from the browser recorder,
// then transcribes, classifies and stores it. The tenant and speaker come from
// the logged-in session, never from the client.
//
// Optional ?language= (e.g. "ur") comes from the Recorder's language toggle:
// auto-detect can mistake Urdu for English and transcribe nonsense, so stating
// the language up front avoids detection entirely.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { processAudio } from "@/lib/pipeline/process";
import { transcribeAudioBytes } from "@/lib/pipeline/transcribe";

export const maxDuration = 60;

export async function POST(request: Request) {
  const session = await auth();
  const tenantId = Number(session?.user?.tenantId);
  if (!session?.user || !Number.isInteger(tenantId) || tenantId <= 0) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const language = new URL(request.url).searchParams.get("language")?.trim() || undefined;
  const speakerName = session.user.firstName?.trim() || session.user.email || "Unknown";
  const contentType = request.headers.get("content-type") || "audio/webm";
  const audio = await request.arrayBuffer();
  if (audio.byteLength === 0) {
    return NextResponse.json({ error: "no audio data received" }, { status: 400 });
  }

  try {
    const result = await processAudio({
      tenantId,
      speakerName,
      source: `web-record:${tenantId}:${Date.now()}`,
      transcribe: (deepgramApiKey) => transcribeAudioBytes(audio, contentType, { language, deepgramApiKey }),
    });
    if (!result) {
      return NextResponse.json({ error: "no transcribable speech detected" }, { status: 422 });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error(`[WebRecord] Failed for tenant_id=${tenantId}:`, err);
    return NextResponse.json({ error: "recording failed" }, { status: 500 });
  }
}
