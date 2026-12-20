// Deepgram audio transcription. Extracted from the original standalone
// transcription val so /process can call it directly in-process instead of
// making a second HTTP hop.
//
// Language handling: Deepgram's language auto-detection (detect_language)
// covers 35 languages on nova-3, but Urdu is NOT one of them (confirmed
// against Deepgram's docs) - a clip in an undetectable language comes back
// with an EMPTY transcript, not an error, which silently dropped every
// Urdu voice memo (no row in `intents`, no visible failure anywhere except
// a "[Process] Empty transcript" log line). Fixed by trying broad
// auto-detect first (handles English + everything else nova-3 supports,
// no hardcoded language assumption), then automatically retrying once with
// an explicit `language=ur` if the first pass comes back empty. If you
// need to support another undetectable language beyond Urdu, add it to
// FALLBACK_LANGUAGES below.

const FALLBACK_LANGUAGES = ["ur"]; // languages nova-3 can transcribe but not auto-detect

function buildDeepgramUrl(model: string, opts: { language?: string; detectLanguage?: boolean }): string {
  const params = new URLSearchParams({ model, smart_format: "true", punctuate: "true" });
  if (opts.detectLanguage) params.set("detect_language", "true");
  if (opts.language) params.set("language", opts.language);
  return `https://api.deepgram.com/v1/listen?${params.toString()}`;
}

async function callDeepgram(
  audioBytes: ArrayBuffer,
  audioContentType: string,
  deepgramKey: string,
  model: string,
  opts: { language?: string; detectLanguage?: boolean },
): Promise<{ transcript: string; raw: unknown }> {
  const dgRes = await fetch(buildDeepgramUrl(model, opts), {
    method: "POST",
    headers: {
      Authorization: `Token ${deepgramKey}`,
      "Content-Type": audioContentType,
    },
    body: audioBytes,
  });

  if (!dgRes.ok) {
    const errText = await dgRes.text();
    throw new Error(`Deepgram error ${dgRes.status}: ${errText}`);
  }

  const dgJson = await dgRes.json();
  const transcript = dgJson?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "";
  return { transcript, raw: dgJson };
}

/**
 * Shared auto-detect + Urdu-fallback logic, used by both
 * transcribeAudioUrl (Slack file URLs) and transcribeAudioBytes (raw bytes,
 * e.g. from the web recorder) once each has actually obtained the audio
 * bytes + content type.
 */
async function transcribeBytes(
  audioBytes: ArrayBuffer,
  audioContentType: string,
  opts: { model?: string; language?: string } = {},
): Promise<{ transcript: string; raw: unknown; languageUsed: string }> {
  const deepgramKey = Deno.env.get("DEEPGRAM_API_KEY");
  if (!deepgramKey) {
    throw new Error("DEEPGRAM_API_KEY is not configured");
  }

  if (!audioBytes || audioBytes.byteLength === 0) {
    throw new Error("no audio data received");
  }

  const model = opts.model || "nova-3";

  // If a specific language was explicitly requested (e.g. by the raw
  // POST / endpoint's ?language= query param), honor it directly - no
  // auto-detect, no fallback chain.
  if (opts.language) {
    const result = await callDeepgram(audioBytes, audioContentType, deepgramKey, model, {
      language: opts.language,
    });
    return { ...result, languageUsed: opts.language };
  }

  // First pass: broad auto-detect (covers nova-3's ~35 supported languages,
  // including English, with no hardcoded assumption).
  const detected = await callDeepgram(audioBytes, audioContentType, deepgramKey, model, {
    detectLanguage: true,
  });
  if (detected.transcript.trim()) {
    return { ...detected, languageUsed: "auto" };
  }

  // Auto-detect came back empty - almost certainly a language nova-3 can
  // transcribe but not detect (e.g. Urdu). Retry once per fallback
  // language rather than giving up silently.
  for (const language of FALLBACK_LANGUAGES) {
    const fallback = await callDeepgram(audioBytes, audioContentType, deepgramKey, model, { language });
    if (fallback.transcript.trim()) {
      return { ...fallback, languageUsed: language };
    }
  }

  // Every attempt came back empty - genuinely no transcribable speech
  // detected, not just a language-detection miss. Return the original
  // auto-detect result so the caller still has the raw Deepgram response
  // to inspect/log.
  return { ...detected, languageUsed: "auto" };
}

export async function transcribeAudioUrl(
  audioUrl: string,
  audioAuthHeader: string,
  opts: { model?: string; language?: string } = {},
): Promise<{ transcript: string; raw: unknown; languageUsed: string }> {
  const fileRes = await fetch(audioUrl, { headers: { Authorization: audioAuthHeader } });
  if (!fileRes.ok) {
    throw new Error(`failed to fetch audioUrl: ${fileRes.status}`);
  }
  const audioContentType = fileRes.headers.get("content-type") || "audio/mp4";
  const audioBytes = await fileRes.arrayBuffer();
  return transcribeBytes(audioBytes, audioContentType, opts);
}

/**
 * Transcribe raw audio bytes directly (no Slack file URL to fetch first) -
 * used by the raw POST / endpoint and by /web-record, the web app
 * recorder's endpoint.
 */
export async function transcribeAudioBytes(
  audioBytes: ArrayBuffer,
  audioContentType: string,
  opts: { model?: string; language?: string } = {},
): Promise<{ transcript: string; raw: unknown; languageUsed: string }> {
  return transcribeBytes(audioBytes, audioContentType, opts);
}
