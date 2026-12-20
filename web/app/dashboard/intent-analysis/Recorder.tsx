"use client";

// Record button using the browser's MediaRecorder API - this is
// web/WEB_APP_PLAN.md Phases 1-3 finally wired together in one component
// (record -> upload -> transcribe/classify/insert), triggered from the
// Intent Analysis page rather than as a separate standalone flow.

import { useRef, useState } from "react";

type RecordingState = "idle" | "recording" | "uploading" | "error";

// "auto" lets Deepgram detect the language on its own (fine for English and
// most other supported languages). Urdu is a deliberate exception: nova-3
// can TRANSCRIBE Urdu but not reliably DETECT it, and the failure mode
// isn't always an empty result the existing fallback would catch - it can
// misdetect Urdu audio as English and confidently transcribe nonsense
// English words instead (e.g. an Urdu clip coming back as "I don't give
// me"). Letting the person state "ur" up front skips auto-detect for that
// clip entirely - see main.tsx's /web-record comment for the full story.
type LanguageChoice = "auto" | "ur";

const LANGUAGE_OPTIONS: { value: LanguageChoice; label: string }[] = [
  { value: "auto", label: "English" },
  { value: "ur", label: "Urdu" },
];

// What /api/intents/record hands back for the recording that was just
// uploaded - shown inline beneath the button so the person can see what was
// actually understood without scrolling down to the table (which may take
// up to one poll cycle to reflect it anyway). intentId is kept so "Clear"
// can actually delete the row, not just hide the preview.
interface LastResult {
  intentId: string;
  rawText: string;
  understoodIntent: string;
  category: string;
  userName: string;
  confidenceScore: number;
}

export default function Recorder({
  onRecorded,
  onDeleted,
}: {
  onRecorded: () => void;
  onDeleted: (intentId: string) => void;
}) {
  const [state, setState] = useState<RecordingState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [lastResult, setLastResult] = useState<LastResult | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [language, setLanguage] = useState<LanguageChoice>("auto");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function startRecording() {
    setErrorMessage(null);
    setLastResult(null); // starting a new recording clears the previous preview
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) clearInterval(timerRef.current);

        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        setState("uploading");

        try {
          const url =
            language === "auto" ? "/api/intents/record" : `/api/intents/record?language=${language}`;
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": blob.type },
            body: blob,
          });
          const body = await res.json();
          if (!res.ok) {
            throw new Error(body.error || "Recording failed");
          }
          setState("idle");
          setElapsedSeconds(0);
          setLastResult({
            intentId: body.intentId,
            rawText: body.rawText,
            understoodIntent: body.understoodIntent,
            category: body.category,
            userName: body.userName,
            confidenceScore: body.confidenceScore,
          });
          onRecorded(); // tells the parent page to refetch the intents list immediately
        } catch (err) {
          setState("error");
          setErrorMessage(err instanceof Error ? err.message : "Recording failed");
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setState("recording");
      setElapsedSeconds(0);
      timerRef.current = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    } catch {
      setState("error");
      setErrorMessage("Microphone access was denied or unavailable.");
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
  }

  async function handleClear() {
    if (!lastResult) return;
    if (!window.confirm("Delete this recording? This can't be undone.")) return;

    setDeleting(true);
    try {
      const res = await fetch(`/api/intents/${lastResult.intentId}`, { method: "DELETE" });
      if (!res.ok && res.status !== 404) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to delete recording");
      }
      onDeleted(lastResult.intentId); // tells the parent to drop it from the list immediately
      setLastResult(null);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to delete recording");
    } finally {
      setDeleting(false);
    }
  }

  const minutes = String(Math.floor(elapsedSeconds / 60)).padStart(1, "0");
  const seconds = String(elapsedSeconds % 60).padStart(2, "0");

  const languageLocked = state === "recording" || state === "uploading";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-moss-line bg-white px-4 py-3 sm:px-5">
        <div className="flex shrink-0 rounded-lg border border-moss-line bg-[#FAF8F2] p-0.5">
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={languageLocked}
              onClick={() => setLanguage(opt.value)}
              aria-pressed={language === opt.value}
              className={
                language === opt.value
                  ? "rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-forest-deep shadow-sm"
                  : "rounded-md px-3 py-1.5 text-xs font-semibold text-ink-soft disabled:opacity-60"
              }
            >
              {opt.label}
            </button>
          ))}
        </div>

        {state === "recording" ? (
          <button
            type="button"
            onClick={stopRecording}
            className="flex shrink-0 items-center gap-2 rounded-lg bg-[#d03b3b] px-4 py-2 text-sm font-semibold text-white"
          >
            <span className="h-2.5 w-2.5 rounded-full bg-white" />
            Stop &mdash; {minutes}:{seconds}
          </button>
        ) : (
          <button
            type="button"
            onClick={startRecording}
            disabled={state === "uploading"}
            className="flex shrink-0 items-center gap-2 rounded-lg bg-clay px-4 py-2 text-sm font-semibold text-[#FFF9F2] disabled:opacity-60"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <rect x="5" y="1" width="4" height="8" rx="2" fill="#FFF9F2" />
              <path d="M2.5 6v1a4.5 4.5 0 009 0V6M7 12v1.5" stroke="#FFF9F2" strokeWidth="1.3" strokeLinecap="round" />
            </svg>
            {state === "uploading" ? "Processing…" : lastResult ? "Record another note" : "Record a note"}
          </button>
        )}

        {errorMessage && <span className="text-sm text-[#d03b3b]">{errorMessage}</span>}
        {state === "idle" && !errorMessage && !lastResult && (
          <span className="hidden text-sm text-ink-soft sm:inline">
            Speak, then stop &mdash; it appears below in a moment.
          </span>
        )}
      </div>

      {lastResult && state === "idle" && (
        <div className="flex flex-col gap-2.5 rounded-xl border border-moss-line bg-[#FAF8F2] px-4 py-3.5 sm:px-5">
          <div className="flex items-start justify-between gap-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-moss">
              Transcribed just now
            </span>
            <button
              type="button"
              onClick={handleClear}
              disabled={deleting}
              className="shrink-0 text-xs font-semibold text-ink-soft hover:text-ink disabled:opacity-60"
            >
              {deleting ? "Deleting…" : "Clear"}
            </button>
          </div>
          <p className="text-sm leading-relaxed text-ink">&ldquo;{lastResult.rawText}&rdquo;</p>
          <div className="flex flex-wrap items-center gap-2 border-t border-moss-line pt-2.5">
            <span className="rounded-full bg-[#E4EAE1] px-2.5 py-1 text-xs font-semibold text-forest-deep">
              {lastResult.category}
            </span>
            <span className="rounded-full bg-[#F5EDE1] px-2.5 py-1 text-xs font-semibold text-clay-deep">
              {Math.round(lastResult.confidenceScore * 100)}% confident
            </span>
            <span className="text-xs text-ink-soft">by {lastResult.userName}</span>
          </div>
          <p className="text-sm text-ink-soft">{lastResult.understoodIntent}</p>
        </div>
      )}
    </div>
  );
}
