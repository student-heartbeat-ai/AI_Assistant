"use client";

import { useRef, useState } from "react";
import type { Dictionary } from "@/dictionaries";
import type { Lang } from "@/lib/i18n";

// Sandbox values only. Safepay's hosted page cannot be pre-filled from here, so
// testers copy these across.
const TEST_DETAILS: [keyof Dictionary["pay"]["labels"], string][] = [
  ["cardOk", "5200000000001005"],
  ["cardFail", "5200000000001013"],
  ["expiry", "12/30"],
  ["cvc", "123"],
  ["name", "Test Customer"],
  ["email", "test@example.com"],
  ["phone", "2015550123"],
  ["address", "1 Test Street"],
  ["city", "Lahore"],
  ["postal", "54000"],
];

type Props = {
  planId: string;
  label: string;
  className: string;
  testMode: boolean;
  lang: Lang;
  t: Dictionary["pay"];
};

export default function PayButton({ planId, label, className, testMode, lang, t }: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState("");
  const [agreed, setAgreed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  async function pay() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId, lang }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      window.location.assign(body.url);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  function start() {
    if (!testMode) return void pay();
    setAgreed(false);
    setCopied("");
    dialog.current?.showModal();
  }

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
    } catch {
      // Copying can be blocked; the value is still on screen to select.
    }
  }

  const errorNote = failed && (
    <p role="alert" className="mt-2 text-center text-sm">
      {t.error}
    </p>
  );

  return (
    <>
      <button type="button" onClick={start} disabled={busy} className={`${className} cursor-pointer disabled:opacity-60`}>
        {busy ? t.busy : label}
      </button>
      {!testMode && errorNote}
      {testMode && (
        <dialog
          ref={dialog}
          aria-labelledby={`test-${planId}`}
          className="m-auto max-h-[90vh] w-[min(520px,92vw)] rounded-[20px] border border-line bg-white p-6 text-start text-ink backdrop:bg-night/70"
        >
          <p id={`test-${planId}`} className="rounded-xl bg-sun px-4 py-3 text-center font-bold">
            {t.testTitle}
          </p>
          <p className="mt-4 text-sm leading-relaxed">
            <strong>{t.testBold}</strong> {t.testText}
          </p>
          <dl className="mt-4 divide-y divide-line text-sm">
            {TEST_DETAILS.map(([key, value]) => (
              <div key={key} className="flex items-center gap-3 py-2">
                <dt className="w-[42%] text-muted">{t.labels[key]}</dt>
                <dd lang="en" dir="ltr" className="flex-1 font-mono">
                  {value}
                </dd>
                <button
                  type="button"
                  onClick={() => copy(value)}
                  aria-label={`${t.copy}: ${t.labels[key]}`}
                  className="cursor-pointer rounded-full border border-line px-3 py-1 text-xs font-bold"
                >
                  {copied === value ? t.copied : t.copy}
                </button>
              </div>
            ))}
          </dl>
          <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1" />
            {t.agree}
          </label>
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="cursor-pointer rounded-full border border-line px-5 py-2.5 font-bold"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              onClick={pay}
              disabled={!agreed || busy}
              className="cursor-pointer rounded-full bg-pink px-5 py-2.5 font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? t.opening : t.continue}
            </button>
          </div>
          {errorNote}
        </dialog>
      )}
    </>
  );
}
