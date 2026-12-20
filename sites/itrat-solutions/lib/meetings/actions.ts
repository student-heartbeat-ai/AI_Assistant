"use server";

// Every action checks the signed-in user itself. joinMeeting is the one anyone
// may call: there the passcode is the check.

import { randomInt, randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { hashPassword, verifyPassword } from "@/lib/auth/password.mjs";
import { canManageMeetings } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import * as zoom from "@/lib/zoom";
import { MAX_DESCRIPTION, MAX_DURATION, MAX_NAME, MAX_PASSCODE, MAX_TITLE, MIN_DURATION, MIN_PASSCODE, statusOf } from "./shared";
import * as db from "./store";
import { sdkSignature, type JoinTicket } from "./zoom-join";

export type MeetingError = "denied" | "invalid" | "past" | "passcodeLength" | "server" | zoom.ZoomProblem;
export type MeetingState = {
  error?: MeetingError;
  ok?: boolean;
  overlap?: boolean;
  /** The passcode just set. */
  passcode?: string;
  id?: string;
  ticket?: JoinTicket;
};
export type JoinState = {
  error?: "passcode" | "name" | "tooMany" | "notStarted" | "ended" | "cancelled" | "invalid" | "server";
  name?: string;
  ticket?: JoinTicket;
};

const field = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// No letters or digits that look alike when read out.
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const randomCode = (length: number) => Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

function read(form: FormData): db.Fields | "invalid" {
  const title = field(form, "title").slice(0, MAX_TITLE);
  const description = field(form, "description").slice(0, MAX_DESCRIPTION);
  const start = new Date(field(form, "startsAt"));
  const duration = Number(field(form, "duration"));
  if (!title || Number.isNaN(start.getTime()) || !Number.isInteger(duration) || duration < MIN_DURATION || duration > MAX_DURATION)
    return "invalid";
  return { title, description, startsAt: start.toISOString(), duration };
}

const inPast = (f: db.Fields) => Date.parse(f.startsAt) < Date.now() - 5 * 60_000;

/** Runs something for an admin or the master, turning failures into messages. */
async function manage(run: (userId: string) => Promise<MeetingState>): Promise<MeetingState> {
  const user = await getCurrentUser();
  if (!user || user.mustChangePassword || !canManageMeetings(user.role)) return { error: "denied" };
  try {
    return await run(user.id);
  } catch (err) {
    console.error("[Meetings]", err instanceof Error ? err.message : err);
    return { error: err instanceof zoom.ZoomError ? err.problem : "server" };
  }
}

/** The meeting named in the form, unless it is cancelled. */
async function current(form: FormData) {
  const meeting = await db.findMeeting(field(form, "id"));
  return meeting && !meeting.cancelled ? meeting : null;
}

export async function createMeeting(_: MeetingState, form: FormData): Promise<MeetingState> {
  return manage(async (userId) => {
    const input = read(form);
    if (input === "invalid") return { error: "invalid" };
    if (inPast(input)) return { error: "past" };

    const sent = field(form, "requestId");
    const id = db.isId(sent) ? sent : randomUUID();
    const passcode = randomCode(8);
    if (!(await db.reserveMeeting(id, input, passcode, await hashPassword(passcode), userId))) return { error: "invalid" };

    let zoomId = "";
    try {
      zoomId = String((await zoom.createZoomMeeting(input, randomCode(10))).id);
      await db.setZoomId(id, zoomId);
    } catch (err) {
      // Keep the two in step: nothing half-made on either side.
      if (zoomId) await zoom.deleteZoomMeeting(zoomId).catch(() => {});
      await db.releaseMeeting(id);
      throw err;
    }
    refresh();
    return { ok: true, id, passcode, overlap: await db.overlaps(id, input) };
  });
}

export async function updateMeeting(_: MeetingState, form: FormData): Promise<MeetingState> {
  return manage(async () => {
    const meeting = await current(form);
    const input = read(form);
    if (!meeting || input === "invalid") return { error: "invalid" };
    // A meeting already under way keeps its start time; only a new time must be ahead.
    if (Math.abs(Date.parse(input.startsAt) - Date.parse(meeting.startsAt)) >= 60_000 && inPast(input)) return { error: "past" };

    await zoom.updateZoomMeeting(meeting.zoomId, input);
    await db.updateMeeting(meeting.id, input);
    refresh();
    return { ok: true, overlap: await db.overlaps(meeting.id, input) };
  });
}

export async function cancelMeeting(_: MeetingState, form: FormData): Promise<MeetingState> {
  return manage(async () => {
    const meeting = await current(form);
    if (!meeting) return { error: "invalid" };
    await zoom.deleteZoomMeeting(meeting.zoomId);
    await db.markCancelled(meeting.id);
    refresh();
    return { ok: true };
  });
}

export async function saveMembers(_: MeetingState, form: FormData): Promise<MeetingState> {
  return manage(async () => {
    const meeting = await current(form);
    if (!meeting) return { error: "invalid" };
    await db.setMembers(meeting.id, form.getAll("member").map(String).filter(db.isId));
    refresh();
    return { ok: true };
  });
}

export async function setPasscode(_: MeetingState, form: FormData): Promise<MeetingState> {
  return manage(async () => {
    const meeting = await current(form);
    if (!meeting) return { error: "invalid" };
    const chosen = field(form, "what") === "generate" ? "" : field(form, "passcode");
    if (chosen && (chosen.length < MIN_PASSCODE || chosen.length > MAX_PASSCODE)) return { error: "passcodeLength" };
    const passcode = chosen || randomCode(8);
    await db.savePasscode(meeting.id, passcode, await hashPassword(passcode));
    refresh();
    return { ok: true, passcode };
  });
}

export async function startMeeting(_: MeetingState, form: FormData): Promise<MeetingState> {
  return manage(async () => {
    const meeting = await current(form);
    const user = await getCurrentUser();
    if (!meeting || !user) return { error: "invalid" };
    const [live, zak] = await Promise.all([zoom.getZoomMeeting(meeting.zoomId), zoom.hostZak()]);
    return {
      ticket: {
        signature: sdkSignature(meeting.zoomId, 1),
        meetingNumber: meeting.zoomId,
        passWord: live.password ?? "",
        userName: user.name,
        zak,
      },
    };
  });
}

const WINDOW_MS = 15 * 60 * 1000;

export async function joinMeeting(_: JoinState, form: FormData): Promise<JoinState> {
  const name = field(form, "name").slice(0, MAX_NAME);
  const passcode = field(form, "passcode");
  if (!name) return { error: "name" };

  try {
    const meeting = await db.findMeeting(field(form, "id"));
    if (!meeting) return { error: "invalid" };
    if (meeting.cancelled) return { error: "cancelled" };

    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
    const attempt = await db.startAttempt(meeting.id, name, ip, new Date(Date.now() - WINDOW_MS));
    // Per address, plus a ceiling for the meeting against many addresses at once.
    if (attempt.fromIp > 5 || attempt.total > 100) return { error: "tooMany", name };
    if (!passcode || passcode.length > MAX_PASSCODE || !(await verifyPassword(passcode, await db.passcodeHash(meeting.id))))
      return { error: "passcode", name };
    await db.markAttempt(attempt.id);

    // An ended meeting needs no call to Zoom unless it might be running late.
    const late = statusOf(meeting, false, Date.now()) === "ended";
    let live: zoom.ZoomMeeting;
    try {
      live = await zoom.getZoomMeeting(meeting.zoomId);
    } catch (err) {
      if (late) return { error: "ended", name };
      throw err;
    }
    if (live.status !== "started") return { error: late ? "ended" : "notStarted", name };

    return {
      name,
      ticket: {
        signature: sdkSignature(meeting.zoomId, 0),
        meetingNumber: meeting.zoomId,
        passWord: live.password ?? "",
        userName: name,
      },
    };
  } catch (err) {
    console.error("[Join]", err instanceof Error ? err.message : err);
    return { error: "server", name };
  }
}
