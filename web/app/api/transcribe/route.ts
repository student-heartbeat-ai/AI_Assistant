// POST /api/transcribe - stateless transcription utility (no database access),
// guarded by the x-transcribe-secret header. Accepts raw audio bytes, or JSON
// { audioUrl, audioAuthHeader?, model?, language? }.

import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { transcribeAudioBytes, transcribeAudioUrl } from "@/lib/pipeline/transcribe";

export const maxDuration = 60;

function secretMatches(provided: string | null): boolean {
  const expected = process.env.TRANSCRIBE_SHARED_SECRET;
  if (!expected || !provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!secretMatches(request.headers.get("x-transcribe-secret"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const contentType = request.headers.get("content-type") || "";
  const query = new URL(request.url).searchParams;
  const model = query.get("model") || undefined; // defaults to nova-3
  const language = query.get("language") || undefined;

  try {
    if (contentType.includes("application/json")) {
      const body = await request.json();
      if (!body.audioUrl) {
        return NextResponse.json({ error: "audioUrl is required" }, { status: 400 });
      }
      return NextResponse.json(
        await transcribeAudioUrl(body.audioUrl, body.audioAuthHeader || "", {
          model: body.model || model,
          language: body.language || language,
        }),
      );
    }
    const audio = await request.arrayBuffer();
    return NextResponse.json(
      await transcribeAudioBytes(audio, contentType || "audio/mp4", { model, language }),
    );
  } catch (err) {
    return NextResponse.json({ error: `transcription failed: ${String(err)}` }, { status: 400 });
  }
}
