"use server";

// Every action checks the signed-in user itself.

import { updateTag } from "next/cache";
import { getCurrentUser } from "@/lib/auth/session";
import { canEditSlides } from "@/lib/auth/roles";
import { hasLang } from "@/lib/i18n";
import { MAX_DESCRIPTION, MAX_HEADING, MAX_SLIDES, SLIDES_TAG, youtubeId, type SlideInput } from "./shared";
import * as slides from "./store";

export type SlideState = { error?: "denied" | "link" | "text" | "full" | "server"; ok?: boolean };

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const isId = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

async function editor() {
  const user = await getCurrentUser();
  return user && !user.mustChangePassword && canEditSlides(user.role) ? user : null;
}

function read(form: FormData): SlideInput | "link" | "text" {
  const chosen = field(form, "lang");
  const lang = hasLang(chosen) ? chosen : null;
  const heading = field(form, "heading").slice(0, MAX_HEADING) || null;
  if (field(form, "kind") === "video") {
    const videoId = youtubeId(field(form, "link"));
    return videoId ? { kind: "video", videoId, heading, description: null, lang } : "link";
  }
  const description = field(form, "description").slice(0, MAX_DESCRIPTION);
  return heading && description ? { kind: "text", videoId: null, heading, description, lang } : "text";
}

/** Runs a change for an editor, then refreshes the home page. */
async function change(run: (userId: string) => Promise<SlideState | void>): Promise<SlideState> {
  const user = await editor();
  if (!user) return { error: "denied" };
  try {
    const result = await run(user.id);
    if (result?.error) return result;
  } catch (err) {
    console.error("[Slides]", err instanceof Error ? err.message : err);
    return { error: "server" };
  }
  updateTag(SLIDES_TAG);
  return { ok: true };
}

/** Adds a slide, or changes it when the form carries an id. */
export async function saveSlide(_: SlideState, form: FormData) {
  return change(async (userId) => {
    const input = read(form);
    if (typeof input === "string") return { error: input };
    const id = field(form, "id");
    if (id) {
      if (isId(id)) await slides.updateSlide(id, input);
      return;
    }
    if ((await slides.listSlides()).length >= MAX_SLIDES) return { error: "full" };
    await slides.createSlide(input, userId);
  });
}

export async function slideAction(_: SlideState, form: FormData) {
  return change(async () => {
    const id = field(form, "id");
    const what = field(form, "what");
    if (!isId(id)) return;
    if (what === "delete") await slides.deleteSlide(id);
    else if (what === "show" || what === "hide") await slides.setSlideVisible(id, what === "show");
    else if (what === "up" || what === "down") await slides.moveSlide(id, what === "up");
  });
}
