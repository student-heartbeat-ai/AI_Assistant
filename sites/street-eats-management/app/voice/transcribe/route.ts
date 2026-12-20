import { backOfficeUser } from "@/lib/auth/actor";
import { COMMANDS_PER_HOUR, MAX_AUDIO_BYTES, MAX_TRANSCRIPT } from "@/lib/voice/rules";
import { voiceStore } from "@/lib/voice/store";
import { transcribe, type Heard } from "@/lib/voice/transcribe";

// Writes a recording down. The recording is read, sent to Deepgram and dropped:
// only the words are kept, in the voice log. Kitchen users have no voice commands.
export const maxDuration = 60;

const json = (body: object, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const user = await backOfficeUser();
  if (!user) return json({ error: "Please sign in." }, 401);

  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!/^(audio|video)\/(webm|ogg|mp4|mpeg|mpeg4|wav|x-wav|wave|aac|x-m4a|m4a)$/.test(type)) return json({ error: "That is not a recording." }, 415);
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_AUDIO_BYTES) return json({ error: "That recording is too long. Keep it under a minute." }, 413);

  const audio = await request.arrayBuffer();
  if (audio.byteLength === 0) return json({ error: "Nothing was recorded." }, 400);
  if (audio.byteLength > MAX_AUDIO_BYTES) return json({ error: "That recording is too long. Keep it under a minute." }, 413);

  try {
    if ((await voiceStore.recentCount(user.id)) >= COMMANDS_PER_HOUR) return json({ error: "That is a lot of voice commands in one hour. Please wait a little, or use the screens." }, 429);
    const heard: Heard = new URL(request.url).searchParams.get("language") === "ur" ? "ur" : "auto";
    const { transcript } = await transcribe(audio, type, heard);
    if (!transcript) return json({ error: "I could not hear any words. Please try again, closer to the microphone." }, 422);
    const words = transcript.replace(/\s+/g, " ").slice(0, MAX_TRANSCRIPT);
    const commandId = await voiceStore.start(user.id, words, heard, /[\u0600-\u06FF]/.test(words) ? "ur" : "en");
    return json({ commandId, transcript: words });
  } catch (err) {
    console.error("[Voice]", err instanceof Error ? err.message : err);
    return json({ error: "The voice service is not answering right now. Please try again in a moment." }, 502);
  }
}
