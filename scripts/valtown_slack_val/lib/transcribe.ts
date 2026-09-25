// Deepgram audio transcription. Extracted from the original standalone
// transcription val so /process can call it directly in-process instead of
// making a second HTTP hop.

function buildDeepgramUrl(model: string, language?: string): string {
  const params = new URLSearchParams({ model, smart_format: "true", punctuate: "true" });
  if (language) params.set("language", language);
  return `https://api.deepgram.com/v1/listen?${params.toString()}`;
}

export async function transcribeAudioUrl(
  audioUrl: string,
  audioAuthHeader: string,
  opts: { model?: string; language?: string } = {},
): Promise<{ transcript: string; raw: unknown }> {
  const deepgramKey = Deno.env.get("DEEPGRAM_API_KEY");
  if (!deepgramKey) {
    throw new Error("DEEPGRAM_API_KEY is not configured");
  }

  const fileRes = await fetch(audioUrl, { headers: { Authorization: audioAuthHeader } });
  if (!fileRes.ok) {
    throw new Error(`failed to fetch audioUrl: ${fileRes.status}`);
  }
  const audioContentType = fileRes.headers.get("content-type") || "audio/mp4";
  const audioBytes = await fileRes.arrayBuffer();

  if (!audioBytes || audioBytes.byteLength === 0) {
    throw new Error("no audio data received");
  }

  const dgRes = await fetch(buildDeepgramUrl(opts.model || "nova-2", opts.language), {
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
