// GET /api/drive/connect - starts the Drive-connect OAuth flow. Redirects
// the admin to Google's consent screen. Role-gated to tenant_admin/
// super_admin, same as Configuration Management - connecting Drive grants
// ongoing access to real tenant files, not something a regular user
// should be able to initiate.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { buildDriveAuthUrl } from "@/lib/google-drive";

function redirectUriFor(request: Request): string {
  return new URL("/api/drive/callback", request.url).toString();
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  if (session.user.role !== "tenant_admin" && session.user.role !== "super_admin") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  // state carries the tenant_id through Google's redirect round-trip - the
  // callback has no session-independent way to know which tenant this
  // authorization is for otherwise (see google-drive.ts's buildDriveAuthUrl
  // doc comment).
  const state = String(session.user.tenantId);
  const authUrl = buildDriveAuthUrl(redirectUriFor(request), state);
  return NextResponse.redirect(authUrl);
}
