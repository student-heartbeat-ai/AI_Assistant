// Deepgram transcription (ported from the Val Town val's lib/transcribe.ts).
//
// Language handling: nova-3's detect_language cannot detect Urdu, so when
// auto-detect returns an empty transcript we retry with language=ur. Known
// gap: Urdu speech can be misdetected as another language and come back
// non-empty - the web recorder's language toggle (?language=ur) avoids that.

const FALLBACK_LANGUAGES = ["ur"];

export interface TranscribeOptions {
  model?: string;
  language?: string;
  deepgramApiKey?: string | null;
}

export interface TranscribeResult {
  transcript: string;
  raw: unknown;
  languageUsed: string;
  durationSeconds: number;
}

async function callDeepgram(
  audio: ArrayBuffer,
  contentType: string,
  apiKey: string,
  model: string,
  opts: { language?: string; detectLanguage?: boolean },
) {
  const params = new URLSearchParams({ model, smart_format: "true", punctuate: "true" });
  if (opts.detectLanguage) params.set("detect_language", "true");
  if (opts.language) params.set("language", opts.language);

  const res = await fetch(`https://api.deepgram.com/v1/listen?${params}`, {
    method: "POST",
    headers: { Authorization: `Token ${apiKey}`, "Content-Type": contentType },
    body: audio,
  });
  if (!res.ok) throw new Error(`Deepgram error ${res.status}: ${await res.text()}`);

  const json = await res.json();
  return {
    transcript: (json?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "") as string,
    raw: json as unknown,
    durationSeconds: Number(json?.metadata?.duration) || 0, // used for cost logging
  };
}

export async function transcribeAudioBytes(
  audio: ArrayBuffer,
  contentType: string,
  opts: TranscribeOptions = {},
): Promise<TranscribeResult> {
  const apiKey = opts.deepgramApiKey || process.env.DEEPGRAM_API_KEY;
  if (!apiKey) throw new Error("DEEPGRAM_API_KEY is not configured");
  if (audio.byteLength === 0) throw new Error("no audio data received");
  const model = opts.model || "nova-3";

  if (opts.language) {
    const result = await callDeepgram(audio, contentType, apiKey, model, { language: opts.language });
    return { ...result, languageUsed: opts.language };
  }

  const detected = await callDeepgram(audio, contentType, apiKey, model, { detectLanguage: true });
  if (detected.transcript.trim()) return { ...detected, languageUsed: "auto" };

  for (const language of FALLBACK_LANGUAGES) {
    const fallback = await callDeepgram(audio, contentType, apiKey, model, { language });
    if (fallback.transcript.trim()) return { ...fallback, languageUsed: language };
  }
  return { ...detected, languageUsed: "auto" };
}

export async function transcribeAudioUrl(
  url: string,
  authHeader: string,
  opts: TranscribeOptions = {},
): Promise<TranscribeResult> {
  const res = await fetch(url, { headers: authHeader ? { Authorization: authHeader } : {} });
  if (!res.ok) throw new Error(`failed to fetch audioUrl: ${res.status}`);
  const contentType = res.headers.get("content-type") || "audio/mp4";
  return transcribeAudioBytes(await res.arrayBuffer(), contentType, opts);
}
