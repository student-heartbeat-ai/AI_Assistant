import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { SLIDES_TAG } from "./shared";
import { listSlides } from "./store";

/** Visible slides for one language. The home page stays up if the database is not. */
export async function homeSlides(lang: string) {
  "use cache";
  cacheTag(SLIDES_TAG);
  cacheLife("minutes");
  try {
    return (await listSlides()).filter((s) => s.visible && (!s.lang || s.lang === lang));
  } catch (err) {
    console.error("[Slides]", err instanceof Error ? err.message : err);
    return [];
  }
}
