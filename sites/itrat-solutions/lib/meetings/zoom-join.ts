// What the browser needs to join through Zoom's Meeting SDK. Signed on the
// server so the SDK secret never leaves it.
import "server-only";
import { createHmac } from "node:crypto";
import { ZoomError } from "@/lib/zoom";

export type JoinTicket = { signature: string; meetingNumber: string; passWord: string; userName: string; zak?: string };

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** role 0: participant. role 1: host. */
export function sdkSignature(meetingNumber: string, role: 0 | 1) {
  const key = process.env.Zoom_client_Id?.trim();
  const secret = process.env.Zoom_Secret?.trim();
  if (!key || !secret) throw new ZoomError("setup", "Zoom_client_Id and Zoom_Secret are not set");

  const iat = Math.floor(Date.now() / 1000) - 30;
  const exp = iat + 2 * 3600;
  const data = `${part({ alg: "HS256", typ: "JWT" })}.${part({ appKey: key, mn: meetingNumber, role, iat, exp, tokenExp: exp })}`;
  return `${data}.${createHmac("sha256", secret).update(data).digest("base64url")}`;
}
