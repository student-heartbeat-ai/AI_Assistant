// The only code that talks to Zoom's API. Server only: it holds the keys.
import "server-only";

const API = "https://api.zoom.us/v2";
const TIMEOUT = 10_000;

export type ZoomProblem = "setup" | "auth" | "scope" | "host" | "gone" | "busy" | "zoom";

export class ZoomError extends Error {
  constructor(
    readonly problem: ZoomProblem,
    detail: string,
  ) {
    super(detail);
  }
}

function setting(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new ZoomError("setup", `${name} is not set`);
  return value;
}

const host = () => encodeURIComponent(setting("ZOOM_HOST_USER_ID"));

// One token is shared by all requests until a minute before it expires.
let cached: { token: string; until: number } | null = null;

async function accessToken() {
  if (cached && Date.now() < cached.until) return cached.token;
  const basic = Buffer.from(`${setting("ZOOM_S2S_CLIENT_ID")}:${setting("ZOOM_S2S_CLIENT_SECRET")}`).toString("base64");
  const account = encodeURIComponent(setting("zoom_account_id"));
  const res = await fetch(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${account}`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}` },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) throw new ZoomError("auth", `Token ${res.status}: ${body.reason ?? body.error ?? ""}`);
  cached = { token: body.access_token, until: Date.now() + (body.expires_in - 60) * 1000 };
  return cached.token;
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let renewed = false;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${await accessToken()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (res.ok) return (res.status === 204 ? undefined : await res.json()) as T;

    if (res.status === 401 && !renewed) {
      renewed = true;
      cached = null;
      continue;
    }
    if (res.status === 429 && attempt < 3) {
      const after = Number(res.headers.get("retry-after"));
      // A daily limit asks for hours; give up instead of holding the request.
      if (!(after > 5)) {
        await wait(after > 0 ? after * 1000 : 500 * 2 ** attempt);
        continue;
      }
    }
    const error = await res.json().catch(() => ({}));
    const message = String(error.message ?? "");
    const problem: ZoomProblem =
      res.status === 429 ? "busy"
      : /scope/i.test(message) ? "scope"
      : res.status === 401 ? "auth"
      : error.code === 1001 ? "host"
      : error.code === 3001 || res.status === 404 ? "gone"
      : "zoom";
    // This ends up in server logs, so the host's address is left out.
    const where = path.split("?")[0].replace(/^\/users\/[^/]+/, "/users/{host}");
    throw new ZoomError(problem, `${method} ${where} ${res.status} ${error.code ?? ""} ${message}`);
  }
}

export type ZoomMeeting = { id: number; status?: string; password?: string };
export type ZoomFields = { title: string; description: string; startsAt: string; duration: number };

const toZoom = (f: ZoomFields) => ({
  topic: f.title,
  agenda: f.description,
  start_time: f.startsAt.replace(/\.\d{3}Z$/, "Z"),
  duration: f.duration,
});

export const createZoomMeeting = (f: ZoomFields, password: string) =>
  call<ZoomMeeting>("POST", `/users/${host()}/meetings`, {
    ...toZoom(f),
    type: 2, // scheduled
    password,
    settings: { join_before_host: false, waiting_room: true, meeting_authentication: false },
  });

export const getZoomMeeting = (id: string) => call<ZoomMeeting>("GET", `/meetings/${encodeURIComponent(id)}`);

export const updateZoomMeeting = (id: string, f: ZoomFields) => call<void>("PATCH", `/meetings/${encodeURIComponent(id)}`, toZoom(f));

/** Deleting a meeting that Zoom no longer has counts as done. */
export async function deleteZoomMeeting(id: string) {
  try {
    await call<void>("DELETE", `/meetings/${encodeURIComponent(id)}`);
  } catch (err) {
    if (!(err instanceof ZoomError && err.problem === "gone")) throw err;
  }
}

export async function listZoomMeetings() {
  const all: { id: number }[] = [];
  let next = "";
  do {
    const page = await call<{ meetings?: { id: number }[]; next_page_token?: string }>(
      "GET",
      `/users/${host()}/meetings?type=scheduled&page_size=30${next ? `&next_page_token=${encodeURIComponent(next)}` : ""}`,
    );
    all.push(...(page.meetings ?? []));
    next = page.next_page_token ?? "";
  } while (next);
  return all;
}

/** Lets our site start a meeting as the host, without a Zoom sign-in. */
export const hostZak = async () => (await call<{ token: string }>("GET", `/users/${host()}/token?type=zak`)).token;
