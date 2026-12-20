// GET /api/drive/callback - Google's OAuth redirect target. Exchanges the
// authorization code for a refresh token and saves the connection.
//
// Security note: `state` (the tenant_id) round-trips through Google
// unauthenticated - a redirect target on its own can't be trusted just
// because it carries a value we generated. This route cross-checks state
// against the CURRENT logged-in session's own tenantId (the session cookie
// is still present on this redirect back into the app) and refuses to
// proceed if they don't match, rather than trusting state alone. This
// closes the gap where a stale or replayed callback URL could otherwise
// attach a Drive grant to the wrong tenant.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { exchangeDriveAuthCode } from "@/lib/google-drive";
import { findActiveUserAccountByEmail, saveDriveConnection } from "@/lib/db";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");

  const documentsUrl = new URL("/dashboard/documents", request.url);

  if (error) {
    documentsUrl.searchParams.set("drive_error", `Google denied access: ${error}`);
    return NextResponse.redirect(documentsUrl);
  }
  if (!code || !state) {
    documentsUrl.searchParams.set("drive_error", "Missing code or state from Google's callback");
    return NextResponse.redirect(documentsUrl);
  }
  if (state !== String(session.user.tenantId)) {
    documentsUrl.searchParams.set("drive_error", "Session mismatch - please try connecting again");
    return NextResponse.redirect(documentsUrl);
  }

  try {
    const redirectUri = new URL("/api/drive/callback", request.url).toString();
    const { refreshTokenEncrypted, refreshTokenIv, email } = await exchangeDriveAuthCode(redirectUri, code);

    // Same "session doesn't carry the numeric account id" gap as
    // Configuration Management's PUT route - see its comment for why
    // this lookup exists and why "google" is hardcoded.
    const account = session.user.email
      ? await findActiveUserAccountByEmail(session.user.email, "google")
      : null;

    await saveDriveConnection({
      tenantId: session.user.tenantId,
      refreshTokenEncrypted,
      refreshTokenIv,
      email,
      connectedByUserId: account?.userAccountId ?? null,
    });

    documentsUrl.searchParams.set("drive_connected", "1");
    return NextResponse.redirect(documentsUrl);
  } catch (err) {
    documentsUrl.searchParams.set(
      "drive_error",
      err instanceof Error ? err.message : "Failed to connect Google Drive",
    );
    return NextResponse.redirect(documentsUrl);
  }
}
