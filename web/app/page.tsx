import Link from "next/link";
import Footer from "./components/Footer";

const STEPS = [
  {
    number: "01",
    title: "Record",
    body: "A voice memo in Slack, or a browser recording — either way, it lands the instant you stop talking.",
  },
  {
    number: "02",
    title: "Transcribe",
    body: "Speech becomes text, in English, Urdu, or dozens of other languages, automatically detected.",
  },
  {
    number: "03",
    title: "Understand",
    body: "Sorted into the right category — inventory, a task, a reminder — with a plain-language read on what you meant.",
  },
  {
    number: "04",
    title: "Act",
    body: "Filed straight into your own records — validated, logged, and ready to review if anything's unclear.",
  },
];

const STATS = [
  { value: "~2 sec", label: "from spoken word to a logged record" },
  { value: "$0.005", label: "the typical cost of one voice note, start to finish" },
  { value: "14", label: "categories a note can be sorted into out of the box" },
];

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      {/* HERO */}
      <div className="mx-auto flex w-full max-w-6xl flex-col-reverse items-center gap-10 px-4 py-10 sm:gap-14 sm:px-10 sm:py-16 lg:flex-row lg:items-center lg:py-24">
        <div className="flex max-w-xl flex-1 flex-col gap-7">
          <span className="text-[13px] font-semibold uppercase tracking-widest text-clay-deep">
            Voice, turned into action
          </span>
          <h1 className="font-serif text-3xl font-medium leading-[1.1] text-forest-deep sm:text-5xl">
            Say what happened. We&rsquo;ll take it from there.
          </h1>
          <p className="max-w-md text-lg leading-relaxed text-ink-soft">
            Speak a voice note in Slack or on the web. Clarion Voice
            transcribes it, understands what you meant, and files it exactly
            where it belongs — inventory updated, a task logged, a reminder
            set — usually in under two seconds.
          </p>

          <div className="mt-2 flex flex-wrap gap-4">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-lg bg-clay px-6 py-3.5 text-[15px] font-semibold text-[#FFF9F2] transition-colors hover:bg-clay-deep"
            >
              Start free <span aria-hidden="true">&rarr;</span>
            </Link>
            <Link
              href="/about"
              className="inline-flex items-center gap-2 rounded-lg border-[1.5px] border-forest px-6 py-3 text-[15px] font-semibold text-forest transition-colors hover:bg-forest hover:text-white"
            >
              See how it works
            </Link>
          </div>

          <div className="mt-2 flex flex-wrap gap-x-7 gap-y-2 text-[13px] text-ink-soft">
            <span>No card required</span>
            <span className="text-moss-line">&bull;</span>
            <span>~$0.005 per note</span>
            <span className="text-moss-line">&bull;</span>
            <span>Live in under a minute</span>
          </div>
        </div>

        {/* Recording preview card */}
        <div className="flex flex-1 justify-center">
          <div className="w-full max-w-[460px] rounded-2xl border border-moss-line bg-white p-8 shadow-[0_24px_60px_-24px_rgba(30,51,37,0.25)]">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-clay">
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <rect x="6" y="1" width="4" height="9" rx="2" fill="#FFF9F2" />
                  <path
                    d="M3 7v1a5 5 0 0010 0V7M8 13v2"
                    stroke="#FFF9F2"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <span className="text-sm font-semibold text-forest-deep">
                Recording &mdash; 0:14
              </span>
            </div>

            <svg viewBox="0 0 400 60" className="mt-5 block h-[60px] w-full" aria-hidden="true">
              <path
                d="M0 30 Q10 12 20 30 T40 30 Q50 46 60 30 T80 30 Q90 8 100 30 T120 30 Q130 40 140 30 T160 30 Q170 14 180 30 T200 30 Q210 44 220 30 T240 30 Q250 10 260 30 T280 30 Q290 42 300 30 T320 30 Q330 16 340 30 T360 30 Q370 40 380 30 T400 30"
                stroke="var(--color-moss)"
                strokeWidth="2"
                fill="none"
              />
            </svg>

            <div className="my-5 h-px bg-moss-line" />

            <div className="flex flex-col gap-2.5">
              <span className="text-[13px] font-semibold uppercase tracking-wider text-moss">
                Understood as
              </span>
              <p className="text-[15px] leading-relaxed text-ink">
                &ldquo;Sold three HP laptops, 16GB RAM, at $1,000 each.&rdquo;
              </p>
              <div className="mt-1 flex gap-2">
                <span className="rounded-full bg-[#EAF0E4] px-3 py-1.5 text-xs font-semibold text-forest-deep">
                  Inventory
                </span>
                <span className="rounded-full bg-[#F5EDE1] px-3 py-1.5 text-xs font-semibold text-clay-deep">
                  92% confident
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* HOW IT WORKS */}
      <div className="bg-forest-deep px-4 py-14 sm:px-10 sm:py-20 lg:py-24">
        <div className="mx-auto flex max-w-6xl flex-col gap-12">
          <div className="flex max-w-xl flex-col gap-3">
            <span className="text-[13px] font-semibold uppercase tracking-widest text-[#C9DDBD]">
              The path a voice note takes
            </span>
            <h2 className="font-serif text-3xl font-medium text-[#FBF8F0] sm:text-4xl">
              Four steps, about two seconds.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step) => (
              <div key={step.number} className="flex flex-col gap-3.5">
                <div className="font-serif text-4xl text-clay">{step.number}</div>
                <h3 className="text-lg font-medium text-[#FBF8F0]">{step.title}</h3>
                <p className="text-[15px] leading-relaxed text-[#B9C8AF]">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* TRUST / STATS */}
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-14 sm:px-10 sm:py-20 lg:flex-row lg:items-start lg:gap-16 lg:py-24">
        <div className="flex flex-col gap-4 lg:w-[360px] lg:flex-none">
          <span className="text-[13px] font-semibold uppercase tracking-widest text-clay-deep">
            Built for the real thing
          </span>
          <h2 className="font-serif text-3xl font-medium leading-tight text-forest-deep">
            Every step logged. Nothing written blind.
          </h2>
          <p className="text-[15px] leading-relaxed text-ink-soft">
            A write to your data only happens after it matches exactly what
            you meant. Anything uncertain waits for a person, not a guess.
          </p>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-5 sm:grid-cols-3">
          {STATS.map((stat) => (
            <div
              key={stat.label}
              className="flex flex-col gap-2 rounded-2xl border border-moss-line bg-white p-7"
            >
              <div className="font-serif text-3xl text-forest">{stat.value}</div>
              <div className="text-sm text-ink-soft">{stat.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* CTA */}
      <div className="mx-6 mb-20 rounded-3xl bg-clay px-8 py-14 sm:mx-10 sm:px-14 lg:mx-auto lg:max-w-6xl">
        <div className="flex flex-col items-start gap-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex max-w-lg flex-col gap-2.5">
            <h2 className="font-serif text-2xl font-medium text-[#FFF9F2] sm:text-3xl">
              Try it with your own voice.
            </h2>
            <p className="text-[15px] text-[#FBE7D3]">
              No setup call needed — connect a channel and speak your first
              note in under a minute.
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#FFF9F2] px-8 py-4 text-base font-semibold text-clay-deep transition-transform hover:scale-[1.02]"
          >
            Get started <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>
      </div>

      <Footer />
    </main>
  );
}
