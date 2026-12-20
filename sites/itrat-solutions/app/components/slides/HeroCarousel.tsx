"use client";

import { useEffect, useState } from "react";
import type { Dictionary } from "@/dictionaries";
import type { Slide } from "@/lib/slides/shared";

const EVERY_MS = 8000;

type Props = {
  /** The page's own heading and introduction: always the last slide. */
  welcome: React.ReactNode;
  slides: (Slide & { tag?: string; dir?: "ltr" | "rtl" })[];
  t: Dictionary["slides"]["carousel"];
};

export default function HeroCarousel({ welcome, slides, t }: Props) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const count = slides.length + 1;
  const active = Math.min(index, count - 1);

  // Stops for a playing video, a visitor reading or using it, the pause button,
  // and anyone who has asked their device for less motion.
  useEffect(() => {
    if (count < 2 || playing || paused || hovered || focused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setIndex((active + 1) % count), EVERY_MS);
    return () => clearTimeout(timer);
  }, [active, count, playing, paused, hovered, focused]);

  if (count === 1) return <>{welcome}</>;

  // Leaving a slide removes its video player, which stops the sound.
  const go = (to: number) => {
    setPlaying(false);
    setIndex((to + count) % count);
  };

  const control = "cursor-pointer rounded-full border border-white/50 text-white hover:bg-white/15";

  return (
    <section
      aria-roledescription="carousel"
      aria-label={t.label}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
    >
      {/* Slides share one cell, so the height does not jump between them. */}
      <div className="grid items-center">
        {[...slides, null].map((slide, i) => (
          <div
            key={slide?.id ?? "welcome"}
            inert={i !== active}
            aria-hidden={i !== active}
            className={`[grid-area:1/1] min-w-0 transition-opacity duration-700 motion-reduce:transition-none ${i === active ? "opacity-100" : "pointer-events-none opacity-0"}`}
          >
            {!slide ? (
              welcome
            ) : slide.kind === "text" ? (
              <div lang={slide.tag} dir={slide.dir ?? "auto"}>
                <h2 className="break-words font-heading text-4xl font-medium leading-[1.15] text-sun sm:text-[44px]">{slide.heading}</h2>
                <p className="mt-6 whitespace-pre-line break-words text-lg leading-[1.8] text-white/90">{slide.description}</p>
              </div>
            ) : (
              <figure>
                <div className="relative aspect-video overflow-hidden rounded-2xl bg-night shadow-2xl">
                  {playing && i === active ? (
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${slide.videoId}?autoplay=1&rel=0`}
                      title={slide.heading || t.video}
                      allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                      referrerPolicy="strict-origin-when-cross-origin"
                      className="absolute inset-0 size-full"
                    />
                  ) : (
                    // Nothing is loaded from YouTube's player until someone presses play.
                    <button type="button" onClick={() => setPlaying(true)} className="group absolute inset-0 cursor-pointer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`https://i.ytimg.com/vi/${slide.videoId}/hqdefault.jpg`} alt="" loading="lazy" className="size-full object-cover" />
                      <span className="absolute inset-0 grid place-items-center">
                        <span className="grid size-16 place-items-center rounded-full bg-pink text-white group-hover:bg-berry">
                          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        </span>
                      </span>
                      <span className="sr-only">
                        {t.play} {slide.heading}
                      </span>
                    </button>
                  )}
                </div>
                {slide.heading && (
                  <figcaption dir="auto" className="mt-3 text-center font-bold">
                    {slide.heading}
                  </figcaption>
                )}
              </figure>
            )}
          </div>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button type="button" onClick={() => go(active - 1)} aria-label={t.previous} className={`${control} size-9 text-xl`}>
          ‹
        </button>
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => go(i)}
            aria-label={t.goTo.replace("{n}", String(i + 1))}
            aria-current={i === active ? "true" : undefined}
            className="grid size-6 cursor-pointer place-items-center"
          >
            <span className={`block rounded-full transition-all ${i === active ? "size-3 bg-sun" : "size-2 bg-white/60"}`} />
          </button>
        ))}
        <button type="button" onClick={() => go(active + 1)} aria-label={t.next} className={`${control} size-9 text-xl`}>
          ›
        </button>
        <button type="button" onClick={() => setPaused(!paused)} className={`${control} ms-2 px-3 py-1 text-xs font-bold`}>
          {paused ? t.resume : t.pause}
        </button>
      </div>
    </section>
  );
}
