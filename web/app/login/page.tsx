"use client";

import { signIn } from "next-auth/react";

export default function LoginPage() {
  return (
    <main className="flex min-h-[calc(100dvh-73px)] flex-col md:flex-row">
      {/* Left panel: illustration */}
      <div className="relative flex min-h-[220px] flex-1 items-end overflow-hidden bg-forest-deep px-6 py-8 sm:min-h-[320px] sm:px-16 sm:py-16 md:min-h-0">
        <div className="relative z-10 flex max-w-md flex-col gap-3 sm:gap-5">
          <span className="text-[13px] font-semibold uppercase tracking-widest text-clay">
            Voice, turned into action
          </span>
          <h1 className="font-serif text-2xl font-medium leading-[1.1] text-[#FBF8F0] sm:text-4xl md:text-5xl">
            Your word is our command.
          </h1>
          <p className="hidden text-base leading-relaxed text-[#B9C8AF] sm:block">
            Speak a voice note in Slack or on the web, and Clarion Voice files
            it exactly where it belongs. It transcribes what you said,
            understands what you meant, and gets it done: inventory updated,
            a task logged, a reminder set, usually in under two seconds.
          </p>
        </div>

        {/* Illustration: sun + hills + pines */}
        <svg
          viewBox="0 0 760 620"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-full w-full"
          preserveAspectRatio="xMidYMax slice"
          aria-hidden="true"
        >
          <circle cx="520" cy="230" r="46" fill="#D8A468" opacity="0.9" />
          <path d="M0 420 Q190 360 380 410 T760 400 V620 H0 Z" fill="#33513A" />
          <path d="M0 470 Q190 430 380 460 T760 450 V620 H0 Z" fill="#294636" />
          <g fill="#1A2E20">
            <path d="M90 300 L140 420 H40 Z" />
            <path d="M170 340 L212 420 H128 Z" />
            <path d="M600 320 L650 440 H550 Z" />
          </g>
          <g stroke="#D8A468" strokeWidth="4" strokeLinecap="round">
            <path d="M260 470 V440" />
            <path d="M300 470 V435" />
            <path d="M340 470 V445" />
          </g>
          <g stroke="#6B8268" strokeWidth="3" strokeLinecap="round" fill="none">
            <path d="M260 440 l-10 -14" />
            <path d="M260 440 l10 -12" />
            <path d="M300 435 l-9 -13" />
            <path d="M300 435 l9 -11" />
            <path d="M340 445 l-9 -13" />
            <path d="M340 445 l9 -11" />
          </g>
          <circle cx="260" cy="422" r="5" fill="#B5651D" />
          <circle cx="340" cy="429" r="5" fill="#B5651D" />
          <rect x="230" y="470" width="140" height="26" rx="3" fill="#8A4A22" />
        </svg>
      </div>

      {/* Right panel: form */}
      <div className="flex flex-1 items-center justify-center bg-paper px-6 py-14 sm:px-16">
        <div className="w-full max-w-sm">
          <h2 className="font-serif text-3xl font-medium text-forest-deep">
            Welcome back
          </h2>
          <p className="mt-2 text-sm text-ink-soft">
            Sign in to your Clarion Voice account.
          </p>

          <div className="mt-8 flex flex-col gap-4">
            <button
              type="button"
              onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
              className="flex items-center justify-center gap-3 rounded-lg border border-moss-line bg-white py-3 text-sm font-semibold text-ink transition-colors hover:bg-[#F5F3EC]"
            >
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                <path
                  d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.9c1.7-1.56 2.7-3.87 2.7-6.62z"
                  fill="#4285F4"
                />
                <path
                  d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.9-2.26c-.8.54-1.83.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.96v2.33A9 9 0 0 0 9 18z"
                  fill="#34A853"
                />
                <path
                  d="M3.95 10.7A5.4 5.4 0 0 1 3.66 9c0-.59.1-1.17.28-1.7V4.97H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.03l3-2.33z"
                  fill="#FBBC05"
                />
                <path
                  d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.97l3 2.33C4.66 5.17 6.65 3.58 9 3.58z"
                  fill="#EA4335"
                />
              </svg>
              Sign in with Google
            </button>

            <p className="text-center text-xs text-ink-soft">
              Only pre-approved accounts can sign in right now.
            </p>

            <div className="my-1 flex items-center gap-3 text-xs text-ink-soft">
              <span className="h-px flex-1 bg-moss-line" />
              Other sign-in methods
              <span className="h-px flex-1 bg-moss-line" />
            </div>

            <div className="flex flex-col gap-3 opacity-50">
              <div className="rounded-lg border border-moss-line bg-white px-3.5 py-2.5 text-sm text-ink-soft">
                Email &amp; password &mdash; coming soon
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
