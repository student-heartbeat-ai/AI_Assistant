// GET /api/tenant-config - masked status of the logged-in tenant's saved
// API keys (never the decrypted values - see lib/db.ts's
// getTenantConfigStatus).
//
// PUT /api/tenant-config - save/replace one or both keys. Role-gated to
// tenant_admin/super_admin (unlike every other /api/intents/* route, which
// only checks tenant_id) - these are live API credentials, not a record a
// regular user should be able to rotate.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { findActiveUserAccountByEmail, getTenantConfigStatus, saveTenantConfig } from "@/lib/db";

function isConfigAdmin(role: string | undefined): boolean {
  return role === "tenant_admin" || role === "super_admin";
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isConfigAdmin(session.user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const status = await getTenantConfigStatus(session.user.tenantId);
  return NextResponse.json(status);
}

export async function PUT(request: Request) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isConfigAdmin(session.user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const deepgramApiKey = typeof body.deepgramApiKey === "string" ? body.deepgramApiKey : undefined;
  const anthropicApiKey = typeof body.anthropicApiKey === "string" ? body.anthropicApiKey : undefined;

  if (deepgramApiKey === undefined && anthropicApiKey === undefined) {
    return NextResponse.json({ error: "no fields to update" }, { status: 400 });
  }

  // The session doesn't carry the numeric user_accounts id (see
  // types/next-auth.d.ts) - only used here for the audit column
  // (updated_by_user_id), which is nullable for exactly this "couldn't
  // resolve it" case. "google" is hardcoded because it's genuinely the
  // only auth provider this app has today (see auth.ts) - if a second
  // provider is ever added, this needs to try each one, or the session
  // needs to start carrying authenticationMethod directly.
  const account = session.user.email
    ? await findActiveUserAccountByEmail(session.user.email, "google")
    : null;

  await saveTenantConfig({
    tenantId: session.user.tenantId,
    deepgramApiKey,
    anthropicApiKey,
    updatedByUserId: account?.userAccountId ?? null,
  });

  const status = await getTenantConfigStatus(session.user.tenantId);
  return NextResponse.json(status);
}
