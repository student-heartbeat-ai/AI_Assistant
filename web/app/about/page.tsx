import Link from "next/link";
import Footer from "../components/Footer";

const VALUES = [
  {
    title: "Nothing written blind",
    body: "A write to your data only happens after it matches exactly what you meant. Anything ambiguous — a name that doesn't match, a description that fits more than one record — waits for a person instead of guessing.",
  },
  {
    title: "Every step is visible",
    body: "The raw transcript, what we understood it to mean, and what happened next are all logged. You can see exactly why a note landed where it did.",
  },
  {
    title: "Built to extend",
    body: "Inventory is the first category we've wired all the way through to an action. The same pipeline already classifies into thirteen others — customer support, reminders, invoices, and more — ready for their own workers.",
  },
];

export default function AboutPage() {
  return (
    <main className="flex flex-1 flex-col">
      {/* HERO */}
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-12 sm:px-10 sm:py-20 lg:py-24">
        <span className="text-[13px] font-semibold uppercase tracking-widest text-clay-deep">
          About Clarion Voice
        </span>
        <h1 className="font-serif text-3xl font-medium leading-[1.1] text-forest-deep sm:text-5xl">
          Voice is the fastest input a person has. We built the part that
          listens.
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-ink-soft">
          Clarion Voice started with a simple problem: someone on a sales
          floor knows exactly what happened — three laptops sold, a
          customer's complaint, a reminder for tomorrow — but typing it into
          the right system takes longer than saying it out loud. So we built
          the part in between: speak it, and it's transcribed, understood,
          and filed correctly, usually before you've set your phone down.
        </p>
      </div>

      {/* HOW IT WORKS RECAP */}
      <div className="bg-forest-deep px-6 py-16 sm:px-10">
        <div className="mx-auto flex max-w-4xl flex-col gap-8">
          <h2 className="font-serif text-2xl font-medium text-[#FBF8F0] sm:text-3xl">
            What happens after you speak
          </h2>
          <ol className="flex flex-col gap-5">
            <li className="flex gap-4">
              <span className="font-serif text-2xl text-clay">01</span>
              <p className="text-[15px] leading-relaxed text-[#B9C8AF]">
                <span className="font-semibold text-[#FBF8F0]">Record.</span>{" "}
                A voice memo in Slack, or a browser recording, arrives the
                instant you stop talking.
              </p>
            </li>
            <li className="flex gap-4">
              <span className="font-serif text-2xl text-clay">02</span>
              <p className="text-[15px] leading-relaxed text-[#B9C8AF]">
                <span className="font-semibold text-[#FBF8F0]">
                  Transcribe.
                </span>{" "}
                Speech becomes text, in English, Urdu, or dozens of other
                languages, detected automatically.
              </p>
            </li>
            <li className="flex gap-4">
              <span className="font-serif text-2xl text-clay">03</span>
              <p className="text-[15px] leading-relaxed text-[#B9C8AF]">
                <span className="font-semibold text-[#FBF8F0]">
                  Understand.
                </span>{" "}
                The transcript is sorted into the right category and rewritten
                as a plain-language read on what you meant.
              </p>
            </li>
            <li className="flex gap-4">
              <span className="font-serif text-2xl text-clay">04</span>
              <p className="text-[15px] leading-relaxed text-[#B9C8AF]">
                <span className="font-semibold text-[#FBF8F0]">Act.</span>{" "}
                Filed straight into your own records, validated first, and
                held for review if anything's unclear.
              </p>
            </li>
          </ol>
        </div>
      </div>

      {/* VALUES */}
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 py-20 sm:px-10 lg:py-24">
        <h2 className="font-serif text-3xl font-medium text-forest-deep">
          What we build carefully
        </h2>
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-3">
          {VALUES.map((value) => (
            <div key={value.title} className="flex flex-col gap-3">
              <h3 className="text-lg font-semibold text-forest-deep">
                {value.title}
              </h3>
              <p className="text-[15px] leading-relaxed text-ink-soft">
                {value.body}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* CTA */}
      <div className="mx-6 mb-20 rounded-3xl bg-clay px-8 py-14 sm:mx-10 sm:px-14 lg:mx-auto lg:max-w-6xl">
        <div className="flex flex-col items-start gap-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex max-w-lg flex-col gap-2.5">
            <h2 className="font-serif text-2xl font-medium text-[#FFF9F2] sm:text-3xl">
              See it work with your own voice.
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
