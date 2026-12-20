"use client";

import { useState, type SubmitEvent } from "react";
import Footer from "../components/Footer";

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    // TODO: wire up to a real submission endpoint.
    setSubmitted(true);
  }

  return (
    <main className="flex flex-1 flex-col">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-10 px-4 py-12 sm:gap-16 sm:px-10 sm:py-20 lg:grid-cols-[1fr_1.1fr] lg:py-24">
        {/* Left: copy + direct info */}
        <div className="flex flex-col gap-7">
          <span className="text-[13px] font-semibold uppercase tracking-widest text-clay-deep">
            Get in touch
          </span>
          <h1 className="font-serif text-3xl font-medium leading-[1.1] text-forest-deep sm:text-4xl">
            Questions before you speak your first note?
          </h1>
          <p className="max-w-md text-lg leading-relaxed text-ink-soft">
            Whether you're setting up your first channel or wondering if a
            category fits your business, we'll get back to you within a
            business day.
          </p>

          <div className="mt-4 flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <span className="text-[13px] font-semibold uppercase tracking-wider text-moss">
                Email
              </span>
              <a
                href="mailto:umais@heartbeat-biz.com"
                className="text-[15px] font-medium text-forest-deep hover:underline"
              >
                umais@heartbeat-biz.com
              </a>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[13px] font-semibold uppercase tracking-wider text-moss">
                Response time
              </span>
              <span className="text-[15px] text-ink">Within one business day</span>
            </div>
          </div>
        </div>

        {/* Right: form */}
        <div className="rounded-2xl border border-moss-line bg-white p-8 sm:p-10">
          {submitted ? (
            <div className="flex flex-col gap-2 py-8 text-center">
              <h2 className="font-serif text-2xl font-medium text-forest-deep">
                Message sent.
              </h2>
              <p className="text-[15px] text-ink-soft">
                We'll be in touch within a business day.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="name" className="text-sm font-semibold text-ink">
                    Name
                  </label>
                  <input
                    id="name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    className="rounded-lg border border-moss-line bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-forest"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="email" className="text-sm font-semibold text-ink">
                    Email
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    className="rounded-lg border border-moss-line bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-forest"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="company" className="text-sm font-semibold text-ink">
                  Company <span className="font-normal text-ink-soft">(optional)</span>
                </label>
                <input
                  id="company"
                  name="company"
                  type="text"
                  autoComplete="organization"
                  className="rounded-lg border border-moss-line bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-forest"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="message" className="text-sm font-semibold text-ink">
                  Message
                </label>
                <textarea
                  id="message"
                  name="message"
                  rows={5}
                  required
                  className="resize-none rounded-lg border border-moss-line bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-forest"
                />
              </div>

              <button
                type="submit"
                className="mt-1 rounded-lg bg-forest-deep py-3 text-sm font-semibold text-[#FBF8F0] transition-colors hover:bg-forest"
              >
                Send message
              </button>
            </form>
          )}
        </div>
      </div>

      <Footer />
    </main>
  );
}
