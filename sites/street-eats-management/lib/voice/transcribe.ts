// Writes a recording down with Deepgram. Follows the Web folder's
// lib/pipeline/transcribe.ts: nova-3 with smart formatting; when the language is
// automatic and nothing comes back, Urdu is tried, because nova-3 cannot
// detect Urdu by itself. The recording is only held in memory for this call.
import "server-only";

export type Heard = "auto" | "ur";

async function call(audio: ArrayBuffer, contentType: string, apiKey: string, options: { language?: string; detect?: boolean }) {
  const params = new URLSearchParams({ model: "nova-3", smart_format: "true", punctuate: "true" });
  if (options.detect) params.set("detect_language", "true");
  if (options.language) params.set("language", options.language);
  const res = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
    method: "POST",
    headers: { Authorization: `Token ${apiKey}`, "Content-Type": contentType },
    body: audio,
    signal: AbortSignal.timeout(45_000),
  });
  // The answer's body is not logged: it can echo parts of the request.
  if (!res.ok) throw new Error(`Deepgram answered ${res.status}`);
  const json = await res.json();
  return {
    transcript: String(json?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "").trim(),
    seconds: Number(json?.metadata?.duration) || 0,
  };
}

export async function transcribe(audio: ArrayBuffer, contentType: string, heard: Heard) {
  const apiKey = process.env.DEEPGRAM_API_KEY?.trim();
  if (!apiKey) throw new Error("DEEPGRAM_API_KEY is not set");
  if (heard === "ur") return call(audio, contentType, apiKey, { language: "ur" });
  const detected = await call(audio, contentType, apiKey, { detect: true });
  if (detected.transcript) return detected;
  return call(audio, contentType, apiKey, { language: "ur" });
}
