import "server-only";
import { getZoomMeeting } from "@/lib/zoom";
import { nearNow, statusOf, type Meeting } from "./shared";

/** Adds a status to each meeting, asking Zoom only about those around now. */
export async function withStatus(meetings: Meeting[]) {
  const now = Date.now();
  return Promise.all(
    meetings.map(async (meeting) => {
      const running =
        nearNow(meeting, now) && (await getZoomMeeting(meeting.zoomId).then((z) => z.status === "started", () => false));
      return { ...meeting, status: statusOf(meeting, running, now) };
    }),
  );
}
