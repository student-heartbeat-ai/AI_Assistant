import "server-only";
import { query } from "@/lib/auth/store-postgres";
import type { Slide, SlideInput } from "./shared";

const COLUMNS = `id, kind, video_id as "videoId", heading, description, lang, visible`;

export async function listSlides() {
  return (await query<Slide>(`select ${COLUMNS} from home_slides order by position, created_at`)).rows;
}

export async function createSlide(s: SlideInput, createdBy: string) {
  await query(
    `insert into home_slides (kind, video_id, heading, description, lang, created_by, position)
     values ($1, $2, $3, $4, $5, $6, (select coalesce(max(position), 0) + 1 from home_slides))`,
    [s.kind, s.videoId, s.heading, s.description, s.lang, createdBy],
  );
}

export async function updateSlide(id: string, s: SlideInput) {
  await query(`update home_slides set kind = $2, video_id = $3, heading = $4, description = $5, lang = $6 where id = $1`, [
    id,
    s.kind,
    s.videoId,
    s.heading,
    s.description,
    s.lang,
  ]);
}

export async function setSlideVisible(id: string, visible: boolean) {
  await query(`update home_slides set visible = $2 where id = $1`, [id, visible]);
}

export async function deleteSlide(id: string) {
  await query(`delete from home_slides where id = $1`, [id]);
}

/** Swaps a slide with its neighbour and renumbers, in one statement. */
export async function moveSlide(id: string, up: boolean) {
  const ids = (await listSlides()).map((s) => s.id);
  const from = ids.indexOf(id);
  const to = from + (up ? -1 : 1);
  if (from < 0 || to < 0 || to >= ids.length) return;
  [ids[from], ids[to]] = [ids[to], ids[from]];
  await query(
    `update home_slides h set position = o.n from unnest($1::uuid[]) with ordinality as o(id, n) where h.id = o.id`,
    [ids],
  );
}
