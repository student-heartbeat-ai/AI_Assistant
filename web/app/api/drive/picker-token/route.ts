// GET /api/drive/picker-token - mints a short-lived Drive access token for
// the Google Picker widget to use client-side (the Picker needs an OAuth
// access token, not the login session cookie, and it needs one scoped to
// drive.readonly - never the raw refresh token itself, which stays
// server-side always). Role-gated to tenant_admin/super_admin, same as the
// rest of the connect/configure flow - only an admin picks the base folder.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getDriveAccessTokenForTenant } from "@/lib/google-drive";

export async function GET() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "tenant_admin" && session.user.role !== "super_admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  try {
    const accessToken = await getDriveAccessTokenForTenant(session.user.tenantId);
    return NextResponse.json({ accessToken });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to mint a Drive access token" },
      { status: 500 },
    );
  }
}
