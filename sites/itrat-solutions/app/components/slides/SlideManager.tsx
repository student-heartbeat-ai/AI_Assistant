"use client";

import { useActionState, useState } from "react";
import type { Dictionary } from "@/dictionaries";
import { LANGUAGES } from "@/lib/i18n";
import { saveSlide, slideAction, type SlideState } from "@/lib/slides/actions";
import { MAX_DESCRIPTION, MAX_HEADING, type Slide } from "@/lib/slides/shared";

type T = Dictionary["slides"];

const input = "mt-1 w-full rounded-xl border border-petal bg-white px-4 py-2.5 text-ink";
const button = "cursor-pointer rounded-full bg-pink px-6 py-2.5 font-bold text-white hover:bg-berry disabled:opacity-60";
const small = "cursor-pointer rounded-full border border-petal px-3 py-1.5 text-sm font-bold hover:bg-rose disabled:opacity-40";

function Message({ state, t }: { state: SlideState; t: T }) {
  if (state.error) return <p role="alert" className="mt-3 rounded-xl bg-rose px-4 py-2 font-bold text-berry">{t.errors[state.error]}</p>;
  if (state.ok) return <p role="status" className="mt-3 rounded-xl bg-blush px-4 py-2 font-bold">{t.saved}</p>;
  return null;
}

/** Adds a slide, or edits one when it is given. */
export function SlideForm({ slide, t }: { slide?: Slide; t: T }) {
  const [state, action, pending] = useActionState(saveSlide, {} as SlideState);
  // Fields are controlled so that a refused entry is not wiped from the form.
  const [kind, setKind] = useState<Slide["kind"]>(slide?.kind ?? "video");
  const [link, setLink] = useState(slide?.videoId ? `https://youtu.be/${slide.videoId}` : "");
  const [heading, setHeading] = useState(slide?.heading ?? "");
  const [description, setDescription] = useState(slide?.description ?? "");
  const [lang, setLang] = useState(slide?.lang ?? "");

  return (
    <form action={action} className="space-y-4">
      {slide && <input type="hidden" name="id" value={slide.id} />}
      <fieldset className="flex flex-wrap gap-5">
        {(["video", "text"] as const).map((value) => (
          <label key={value} className="flex cursor-pointer items-center gap-2 font-bold">
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} />
            {value === "video" ? t.kindVideo : t.kindText}
          </label>
        ))}
      </fieldset>

      {kind === "video" && (
        <label className="block text-sm font-bold">
          {t.videoLink}
          <input name="link" type="url" dir="ltr" required value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.youtube.com/watch?v=…" className={input} />
        </label>
      )}
      <label className="block text-sm font-bold">
        {kind === "video" ? t.title : t.heading}
        <input name="heading" type="text" dir="auto" required={kind === "text"} maxLength={MAX_HEADING} value={heading} onChange={(e) => setHeading(e.target.value)} className={input} />
      </label>
      {kind === "text" && (
        <label className="block text-sm font-bold">
          {t.description}
          <textarea name="description" dir="auto" required rows={4} maxLength={MAX_DESCRIPTION} value={description} onChange={(e) => setDescription(e.target.value)} className={input} />
        </label>
      )}
      <label className="block text-sm font-bold">
        {t.language}
        <select name="lang" value={lang} onChange={(e) => setLang(e.target.value)} className={input}>
          <option value="">{t.allLanguages}</option>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pending} className={button}>
        {slide ? t.save : t.add}
      </button>
      <Message state={state} t={t} />
    </form>
  );
}

export function SlideRow({ slide, first, last, t }: { slide: Slide; first: boolean; last: boolean; t: T }) {
  const [state, action, pending] = useActionState(slideAction, {} as SlideState);
  const language = LANGUAGES.find((l) => l.code === slide.lang)?.name ?? t.allLanguages;
  const act = (what: string, label: string, disabled = false) => (
    <button type="submit" name="what" value={what} disabled={pending || disabled} className={small}>
      {label}
    </button>
  );

  return (
    <li className="rounded-[20px] border border-line bg-white p-5">
      <div className="flex items-start gap-4">
        {slide.videoId && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`https://i.ytimg.com/vi/${slide.videoId}/default.jpg`} alt="" className="w-24 shrink-0 rounded-lg" />
        )}
        <div className="min-w-0">
          <p dir="auto" className="break-words font-bold">
            {slide.heading || t.kindVideo}
          </p>
          <p dir="auto" className="line-clamp-2 break-words text-sm text-muted">
            {slide.description}
          </p>
          <p className="mt-1 text-sm text-muted">
            <bdi>{language}</bdi>
            {!slide.visible && <strong className="ms-2 text-berry">{t.hidden}</strong>}
          </p>
        </div>
      </div>

      <form
        action={action}
        onSubmit={(e) => {
          const clicked = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          if (clicked?.value === "delete" && !window.confirm(t.deleteConfirm)) e.preventDefault();
        }}
        className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4"
      >
        <input type="hidden" name="id" value={slide.id} />
        {act("up", t.moveUp, first)}
        {act("down", t.moveDown, last)}
        {slide.visible ? act("hide", t.hide) : act("show", t.show)}
        {act("delete", t.delete)}
      </form>
      {state.error && <Message state={state} t={t} />}

      <details className="mt-3">
        <summary className={`${small} inline-block`}>{t.edit}</summary>
        <div className="mt-4">
          <SlideForm slide={slide} t={t} />
        </div>
      </details>
    </li>
  );
}
