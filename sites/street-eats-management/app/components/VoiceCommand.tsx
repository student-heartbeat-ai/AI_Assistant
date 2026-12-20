"use client";

// The microphone button and everything it opens: recording, the written words,
// the confirmation screen and the result. Nothing is saved until Confirm.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { analyzeVoice, cancelVoice, confirmVoice } from "@/lib/voice/actions";
import { ACTION_NAMES, MAX_SECONDS, type Action, type Analysis, type Draft, type Lang } from "@/lib/voice/rules";
import type { ConfirmResult } from "@/lib/voice/actions";
import { formatQuantity } from "@/lib/format";
import { primary, secondary } from "./forms";
import { Icon } from "./ui";
import VoiceReview, { problems } from "./voice-review";

type Step = "start" | "recording" | "writing" | "reading" | "review" | "saving" | "done";
type Short = Extract<ConfirmResult, { status: "short" }>["shortages"];

const EXAMPLES: Record<Action, string> = {
  order: "“Order 2 chicken burgers with extra sauce and 1 large fries, table 4”",
  sale: "“Completed sale for 3 zinger burgers and 2 Cokes, paid cash”",
  purchase: "“Purchased 20 kg chicken for 150 rupees from Ali Traders”",
  expense: "“Paid 300 rupees electricity bill yesterday”",
};

const mm = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export default function VoiceCommand({ actions }: { actions: Action[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closing = useRef(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [step, setStep] = useState<Step>("start");
  const [heard, setHeard] = useState<"auto" | "ur">("auto");
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState("");
  const [commandId, setCommandId] = useState("");
  const [transcript, setTranscript] = useState("");
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [branch, setBranch] = useState("");
  const [result, setResult] = useState<Extract<ConfirmResult, { status: "done" }> | null>(null);
  const [short, setShort] = useState<Short | null>(null);

  const lang: Lang = analysis?.language ?? "en";
  const ur = lang === "ur";

  useEffect(() => () => release(), []);

  function release() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }

  function reset() {
    release();
    recorder.current = null;
    setStep("start");
    setProblem("");
    setCommandId("");
    setTranscript("");
    setAnalysis(null);
    setDraft(null);
    setResult(null);
    setShort(null);
    setSeconds(0);
  }

  function open() {
    reset();
    // The branch the page is showing, when it shows one.
    setBranch(new URLSearchParams(window.location.search).get("branch") ?? "");
    dialog.current?.showModal();
  }

  /** Closing without saving: the words stay in the log as Cancelled, nothing else changes. */
  function close() {
    release();
    if (recorder.current && recorder.current.state !== "inactive") {
      recorder.current.onstop = null;
      recorder.current.stop();
    }
    if (commandId && step !== "done") void cancelVoice(commandId);
    if (dialog.current?.open) {
      closing.current = true;
      dialog.current.close();
    }
    reset();
  }

  async function start() {
    setProblem("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setProblem("This browser cannot record. Voice commands need a secure (https) page and a recent browser.");
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setProblem("The microphone is blocked. Allow it in the browser's address bar, then try again.");
      return;
    }
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream.current);
    recorder.current = rec;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      release();
      void send(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
    };
    rec.start();
    setSeconds(0);
    setStep("recording");
    let n = 0;
    timer.current = setInterval(() => {
      n += 1;
      setSeconds(n);
      if (n >= MAX_SECONDS && rec.state === "recording") rec.stop();
    }, 1000);
  }

  function stop() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  async function send(blob: Blob) {
    setStep("writing");
    try {
      const res = await fetch(`/voice/transcribe?language=${heard}`, { method: "POST", headers: { "Content-Type": blob.type.split(";")[0] || "audio/webm" }, body: blob });
      const body = (await res.json().catch(() => ({}))) as { commandId?: string; transcript?: string; error?: string };
      if (!res.ok || !body.commandId || !body.transcript) {
        setProblem(body.error ?? "The recording could not be written down. Please try again.");
        setStep("start");
        return;
      }
      setCommandId(body.commandId);
      setTranscript(body.transcript);
      await read(body.commandId, body.transcript, branch);
    } catch {
      setProblem("Could not reach the server. Check the connection and try again.");
      setStep("start");
    }
  }

  async function read(id: string, words: string, where: string, action?: Action) {
    setStep("reading");
    setProblem("");
    const r = await analyzeVoice({ commandId: id, transcript: words, branch: where, action });
    if (r.status === "error") {
      setProblem(r.message);
      setStep(analysis ? "review" : "start");
      return;
    }
    setAnalysis(r.analysis);
    setDraft(r.analysis.draft);
    setBranch(r.analysis.draft?.branch ?? where);
    setShort(null);
    setStep("review");
  }

  async function confirm(confirmShort = false) {
    if (!analysis || !draft) return;
    setStep("saving");
    setProblem("");
    const r = await confirmVoice({ commandId, draft, confirmShort });
    if (r.status === "done") {
      setResult(r);
      setStep("done");
    } else if (r.status === "short") {
      setShort(r.shortages);
      setStep("review");
    } else {
      setProblem(r.message);
      setStep("review");
    }
  }

  const todo = analysis && draft && analysis.catalog ? problems(draft, analysis.catalog, analysis.date.today, lang) : [];
  const busy = step === "writing" || step === "reading" || step === "saving";

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label="Voice command"
        title="Voice command: say an order, sale, purchase or expense"
        className="fixed right-4 bottom-20 z-40 lg:bottom-4 grid size-14 cursor-pointer place-items-center rounded-full bg-accent text-ink shadow-lg ring-2 ring-white print:hidden"
      >
        <Icon name="mic" className="size-7" />
      </button>

      <dialog
        ref={dialog}
        onClose={() => {
          // Escape closes the screen the same way Cancel does.
          if (closing.current) closing.current = false;
          else close();
        }}
        className="m-auto w-[min(40rem,calc(100vw-1rem))] rounded-2xl p-0 backdrop:bg-black/50"
      >
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center gap-3 border-b border-line px-5 py-3">
            <Icon name="mic" className="size-6 text-brand" />
            <h2 className="mr-auto text-lg font-extrabold">Voice command</h2>
            <button type="button" onClick={close} aria-label="Close" className="cursor-pointer rounded-lg px-2 py-1 text-xl leading-none">
              ✕
            </button>
          </div>

          <div className="space-y-4 overflow-y-auto px-5 py-4">
            {problem && (
              <p role="alert" className="rounded-lg border border-danger bg-white px-3 py-2 text-sm font-bold text-danger">
                {problem}
              </p>
            )}

            {step === "start" && (
              <div className="space-y-4">
                <p>Tap the microphone, say what you want to do in English, Urdu or both, then tap Stop. You check it before anything is saved.</p>
                <div role="radiogroup" aria-label="Language" className="flex gap-2">
                  {(
                    [
                      ["auto", "English / mixed"],
                      ["ur", "اردو"],
                    ] as const
                  ).map(([id, name]) => (
                    <button key={id} type="button" role="radio" aria-checked={heard === id} onClick={() => setHeard(id)} className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-bold ${heard === id ? "border-brand bg-brand text-white" : "border-line bg-white"}`}>
                      {name}
                    </button>
                  ))}
                </div>
                <button type="button" onClick={start} className="mx-auto flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-brand px-10 py-5 font-bold text-brand">
                  <Icon name="mic" className="size-10" />
                  Tap to speak
                </button>
                <div className="rounded-xl bg-page px-4 py-3 text-sm">
                  <p className="font-bold">You can say, for example:</p>
                  <ul className="mt-1 list-disc space-y-1 ps-5">
                    {actions.map((a) => (
                      <li key={a}>{EXAMPLES[a]}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-muted">You can also say a date, such as “yesterday”, “last Friday” or “kal”. Only expenses are recorded on that date.</p>
                </div>
              </div>
            )}

            {step === "recording" && (
              <div className="flex flex-col items-center gap-4 py-4" role="status" aria-live="polite">
                <p className="flex items-center gap-2 text-lg font-extrabold text-danger">
                  <span className="size-4 animate-pulse rounded-full bg-danger" aria-hidden="true" />
                  Recording… {mm(seconds)}
                </p>
                <button type="button" onClick={stop} className="flex cursor-pointer items-center gap-2 rounded-xl bg-danger px-8 py-3 text-lg font-bold text-white">
                  <Icon name="stop" className="size-6 fill-current" />
                  Stop
                </button>
                <p className="text-sm text-muted">It stops by itself after {MAX_SECONDS} seconds.</p>
              </div>
            )}

            {(step === "writing" || step === "reading" || step === "saving") && (
              <div className="py-6 text-center" role="status" aria-live="polite">
                <p className="font-bold">{step === "writing" ? "Writing down what you said…" : step === "reading" ? "Working out what you want…" : "Saving…"}</p>
                {transcript && step !== "writing" && <p className="mt-2 text-sm text-muted">“{transcript}”</p>}
              </div>
            )}

            {step === "review" && analysis && (
              <>
                <TranscriptBox
                  transcript={transcript}
                  setTranscript={setTranscript}
                  onRead={() => read(commandId, transcript, branch)}
                  busy={busy}
                />

                {analysis.status === "ready" && draft && analysis.catalog ? (
                  <>
                    {analysis.branches.length > 1 && draft.action !== "expense" && (
                      <label className="block">
                        <span className="mb-1 block text-sm font-bold">Branch</span>
                        <select
                          value={branch}
                          onChange={(e) => {
                            setBranch(e.target.value);
                            void read(commandId, transcript, e.target.value, analysis.action === "unknown" ? undefined : analysis.action);
                          }}
                          className="w-full rounded-lg border border-line bg-white px-3.5 py-2"
                        >
                          {analysis.branches.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <p className="text-sm font-bold">
                      {ACTION_NAMES.en[draft.action]}
                      {ur && <span dir="rtl" lang="ur" className="font-urdu ms-2">({ACTION_NAMES.ur[draft.action]})</span>}
                    </p>
                    <VoiceReview analysis={analysis} draft={draft} setDraft={setDraft} lang={lang} />
                    {short && (
                      <div dir={ur ? "rtl" : "ltr"} lang={lang} role="alert" className={`rounded-lg border border-danger bg-white px-3 py-2 text-sm ${ur ? "font-urdu" : ""}`}>
                        <p className="font-bold text-danger">{ur ? "اسٹاک کم ہے:" : "Stock is short:"}</p>
                        <ul className="list-disc ps-5">
                          {short.map((s) => (
                            <li key={s.name}>
                              {s.name}: {ur ? "ضرورت" : "needs"} {formatQuantity(s.needed)} {s.unit}, {ur ? "موجود" : "has"} {formatQuantity(s.available)}
                            </li>
                          ))}
                        </ul>
                        <p className="mt-1">{ur ? "پھر بھی جاری رکھنا چاہتے ہیں؟ اسٹاک منفی ہو سکتا ہے۔" : "Do you want to go ahead anyway? Stock will go below zero."}</p>
                        <button type="button" onClick={() => confirm(true)} className={`${secondary} mt-2`}>
                          {ur ? "پھر بھی محفوظ کریں" : "Go ahead anyway"}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <Unclear analysis={analysis} actions={actions} onPick={(a) => read(commandId, transcript, branch, a)} onRetry={() => {
                      if (commandId) void cancelVoice(commandId);
                      reset();
                    }} busy={busy} />
                )}
              </>
            )}

            {step === "done" && result && (
              <div dir={ur ? "rtl" : "ltr"} lang={lang} className={`space-y-4 py-4 text-center ${ur ? "font-urdu" : ""}`} role="status" aria-live="polite">
                <p className="text-5xl" aria-hidden="true">✅</p>
                <p className="text-lg font-extrabold">{result.message}</p>
                <Link href={result.href} onClick={() => dialog.current?.close()} className={`${primary} inline-block`}>
                  {result.link}
                </Link>
                <div>
                  <button type="button" onClick={reset} className="cursor-pointer text-sm font-bold underline">
                    {ur ? "ایک اور کمانڈ" : "Give another command"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {step === "review" && analysis?.status === "ready" && draft && (
            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-5 py-3">
              <button type="button" onClick={close} className={secondary}>
                {ur ? "منسوخ کریں" : "Cancel"}
              </button>
              <button type="button" disabled={busy || todo.length > 0} onClick={() => confirm(false)} className={primary}>
                {ur ? "تصدیق کریں" : "Confirm"}
              </button>
            </div>
          )}
        </div>
      </dialog>
    </>
  );
}

function TranscriptBox({ transcript, setTranscript, onRead, busy }: { transcript: string; setTranscript: (t: string) => void; onRead: () => void; busy: boolean }) {
  const [changed, setChanged] = useState(false);
  const rtl = /[\u0600-\u06FF]/.test(transcript);
  return (
    <div>
      <label className="mb-1 block text-sm font-bold" htmlFor="voice-transcript">
        What you said
      </label>
      <textarea
        id="voice-transcript"
        value={transcript}
        dir={rtl ? "rtl" : "ltr"}
        rows={2}
        maxLength={600}
        onChange={(e) => {
          setTranscript(e.target.value);
          setChanged(true);
        }}
        className={`w-full rounded-lg border border-line bg-white px-3.5 py-2 ${rtl ? "font-urdu" : ""}`}
      />
      {changed && (
        <button
          type="button"
          disabled={busy || !transcript.trim()}
          onClick={() => {
            setChanged(false);
            onRead();
          }}
          className="mt-1 cursor-pointer rounded-lg border border-brand px-3 py-1.5 text-sm font-bold text-brand disabled:opacity-60"
        >
          Read it again
        </button>
      )}
      {!changed && <p className="mt-1 text-xs text-muted">Misheard something? Correct the words above and press “Read it again”, or fix the details below.</p>}
    </div>
  );
}

function Unclear({ analysis, actions, onPick, onRetry, busy }: { analysis: Analysis; actions: Action[]; onPick: (a: Action) => void; onRetry: () => void; busy: boolean }) {
  const ur = analysis.language === "ur";
  const denied = analysis.status === "denied";
  return (
    <div className="space-y-3" role="status">
      <p dir={ur ? "rtl" : "ltr"} lang={analysis.language} className={`rounded-lg border ${denied ? "border-danger" : "border-accent"} bg-white px-3 py-2 font-bold ${ur ? "font-urdu" : ""}`}>
        {analysis.message}
      </p>
      {analysis.understood && (
        <p dir={ur ? "rtl" : "ltr"} lang={analysis.language} className={`text-sm text-muted ${ur ? "font-urdu" : ""}`}>
          {analysis.understood}
        </p>
      )}
      {!denied && (
        <div>
          <p className="mb-2 text-sm font-bold">Or choose what you want to do with these words:</p>
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => (
              <button key={a} type="button" disabled={busy} onClick={() => onPick(a)} className="cursor-pointer rounded-full border border-brand px-4 py-1.5 text-sm font-bold text-brand disabled:opacity-60">
                {ACTION_NAMES.en[a]}
              </button>
            ))}
          </div>
        </div>
      )}
      <button type="button" onClick={onRetry} className={secondary}>
        Try again
      </button>
    </div>
  );
}
