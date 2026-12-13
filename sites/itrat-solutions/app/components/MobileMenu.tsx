"use client";

import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import LanguageSwitcher from "./LanguageSwitcher";

type Props = {
  lang: Lang;
  links: string[][]; // [label, href]
  cta: { label: string; href: string };
  labels: { nav: string; menu: string; close: string; language: string };
};

// A Qur'an as the menu button: closed with an ornamented cover, and when tapped
// it opens and gives off light. No scripture is drawn, so none is ever shown
// too small to read.
function Book({ open }: { open: boolean }) {
  const move = "transition-all duration-500 ease-out motion-reduce:transition-none";
  // Both halves of the open book grow out from the spine in the middle.
  const page = `${move} [transform-origin:32px_32px] ${open ? "scale-x-100 opacity-100" : "scale-x-0 opacity-0"}`;

  return (
    <svg width="58" height="58" viewBox="0 0 64 64" aria-hidden="true" className="overflow-visible">
      <defs>
        <radialGradient id="quran-light">
          <stop offset="0%" stopColor="#fffdf0" />
          <stop offset="35%" stopColor="#ffe14d" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#ffb400" stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="32" cy="32" r="30" fill="#2b0a57" />

      {/* The light: a glow and rays that spread past the button. */}
      <g className={`${move} [transform-origin:32px_30px] ${open ? "scale-100 opacity-100" : "scale-0 opacity-0"}`}>
        <circle cx="32" cy="26" r="30" fill="url(#quran-light)" className={open ? "animate-pulse motion-reduce:animate-none" : ""} />
        <path
          d="M32 17V-4M22 19L11 0M42 19L53 0M15 25L-5 14M49 25L69 14M13 34H-7M51 34H71"
          stroke="#ffb400"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </g>

      {/* Open */}
      <g stroke="#b8005a" strokeWidth="1.2" strokeLinejoin="round">
        <g className={page}>
          <path d="M32 23C27 19 20 19 13 21.5V42c7-2.5 14-2.5 19 1.5Z" fill="#fffdf5" />
          <path d="M17 27c4-1 8-.8 11 .8M17 32c4-1 8-.8 11 .8M17 37c4-1 8-.8 11 .8" fill="none" stroke="#c9a227" strokeLinecap="round" />
        </g>
        <g className={page}>
          <path d="M32 23c5-4 12-4 19-1.500V42c-7-2.500-14-2.500-19 1.500Z" fill="#fffdf5" />
          <path d="M47 27c-4-1-8-.8-11 .8M47 32c-4-1-8-.8-11 .8M47 37c-4-1-8-.8-11 .8" fill="none" stroke="#c9a227" strokeLinecap="round" />
        </g>
      </g>

      {/* Closed: an Arabic book, so its spine is on the right. */}
      <g className={`${move} [transform-origin:43px_32px] ${open ? "scale-x-0 opacity-0" : "scale-x-100 opacity-100"}`}>
        <rect x="20" y="16" width="25" height="32" rx="2.5" fill="#0f7a5a" stroke="#ffe14d" strokeWidth="1.4" />
        <path d="M40.500 16v32" stroke="#ffe14d" strokeWidth="1.2" />
        <rect x="23" y="19" width="14.500" height="26" rx="1" fill="none" stroke="#ffe14d" strokeWidth="0.8" />
        <path d="M30.250 25l2 4.500 4.500 2.500-4.500 2.500-2 4.500-2-4.500-4.500-2.500 4.500-2.500Z" fill="#ffe14d" />
      </g>

      {/* The stand */}
      <path d="M22 54l20-7M42 54l-20-7" stroke="#ffe14d" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export default function MobileMenu({ lang, links, cta, labels }: Props) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        className="relative z-10 flex cursor-pointer flex-col items-center gap-0.5 rounded-xl"
      >
        <Book open={open} />
        <span className="text-xs font-bold">{open ? labels.close : labels.menu}</span>
      </button>

      {/* Spans the header, lit from the corner where the book is. */}
      <div
        id="mobile-menu"
        inert={!open}
        className={`absolute inset-x-0 top-full origin-top bg-night text-center text-white shadow-2xl transition-all duration-300 motion-reduce:transition-none ${open ? "visible scale-y-100 opacity-100" : "invisible scale-y-95 opacity-0"}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_85%_0%,rgba(255,225,77,0.45),transparent)] rtl:bg-[radial-gradient(ellipse_70%_55%_at_15%_0%,rgba(255,225,77,0.45),transparent)]"
        />
        <nav aria-label={labels.nav} className="relative flex flex-col items-center gap-1 px-5 py-6">
          {links.map(([label, href]) => (
            <a key={href} href={href} onClick={() => setOpen(false)} className="w-full py-2.5 text-lg hover:text-sun">
              {label}
            </a>
          ))}
          <a href={cta.href} onClick={() => setOpen(false)} className="mt-3 rounded-full bg-sun px-7 py-3 font-bold text-night">
            {cta.label}
          </a>
          <LanguageSwitcher lang={lang} label={labels.language} className="mt-5 bg-cream text-ink" />
        </nav>
      </div>
    </div>
  );
}
