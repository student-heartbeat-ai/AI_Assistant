// Types and rules used by both the server and the browser.

export const MAX_TITLE = 200;
export const MAX_DESCRIPTION = 2000;
export const MIN_DURATION = 5;
export const MAX_DURATION = 480;
export const MIN_PASSCODE = 6;
export const MAX_PASSCODE = 32;
export const MAX_NAME = 60;

export type Meeting = {
  id: string;
  zoomId: string;
  title: string;
  description: string;
  startsAt: string; // ISO, UTC
  duration: number; // minutes
  cancelled: boolean;
};

export type Status = "upcoming" | "live" | "ended" | "cancelled";

export const endsAt = (m: Meeting) => Date.parse(m.startsAt) + m.duration * 60_000;

/** Whether Zoom is worth asking if the meeting is running. */
export const nearNow = (m: Meeting, now: number) =>
  !m.cancelled && now > Date.parse(m.startsAt) - 12 * 3_600_000 && now < endsAt(m) + 6 * 3_600_000;

/** By the clock alone, without asking Zoom. */
export const statusNow = (m: Meeting) => statusOf(m, false, Date.now());

/** `running` is what Zoom says; false when it was not asked or did not answer. */
export function statusOf(m: Meeting, running: boolean, now: number): Status {
  if (m.cancelled) return "cancelled";
  if (running) return "live";
  return now > endsAt(m) ? "ended" : "upcoming";
}
