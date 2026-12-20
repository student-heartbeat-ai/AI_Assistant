// GET /api/usage - per-reason cost breakdown for the logged-in tenant,
// optionally filtered to a time range via ?since=<ISO date>. Role-gated
// to tenant_admin/super_admin, same as the page shell.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getUsageBreakdown } from "@/lib/db";

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "tenant_admin" && session.user.role !== "super_admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const sinceParam = new URL(request.url).searchParams.get("since");
  const since = sinceParam ? new Date(sinceParam) : undefined;
  if (sinceParam && (!since || Number.isNaN(since.getTime()))) {
    return NextResponse.json({ error: "invalid since parameter" }, { status: 400 });
  }

  const breakdown = await getUsageBreakdown(session.user.tenantId, { since });
  return NextResponse.json({ breakdown });
}
