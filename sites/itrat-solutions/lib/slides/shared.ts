// Used by both server and browser code.

export type Slide = {
  id: string;
  kind: "video" | "text";
  videoId: string | null;
  heading: string | null;
  description: string | null;
  lang: string | null;
  visible: boolean;
};

export type SlideInput = Pick<Slide, "kind" | "videoId" | "heading" | "description" | "lang">;

export const MAX_SLIDES = 20;
export const MAX_HEADING = 80;
export const MAX_DESCRIPTION = 300;
export const SLIDES_TAG = "home-slides";

/** The 11-character id from a YouTube link, or null. Only the id is ever stored. */
export function youtubeId(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link.trim().replace(/^(?!https?:\/\/)/i, "https://"));
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m)\./, "");
  const [, first, second] = url.pathname.split("/");
  let id: string | null | undefined = null;
  if (host === "youtu.be") id = first;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = first === "watch" ? url.searchParams.get("v") : ["shorts", "embed", "live"].includes(first) ? second : null;
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}
