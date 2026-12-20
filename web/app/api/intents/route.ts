// GET /api/intents - list the logged-in user's tenant's intents. Polled by
// the Intent Analysis page (see web/WEB_APP_PLAN.md's decision: polling,
// not real WebSockets, since Vercel is serverless and has no persistent
// process to hold socket connections open).
//
// DELETE /api/intents - "Clear all": permanently deletes every intent for
// the logged-in user's tenant. The confirmation step lives in the client
// (a modal/confirm before this is ever called) - this route deletes
// unconditionally once called, same as the per-row DELETE in [id]/route.ts.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { deleteAllIntents, listIntents } from "@/lib/db";

export async function GET() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const intents = await listIntents(session.user.tenantId);
  return NextResponse.json({ intents });
}

export async function DELETE() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const deletedCount = await deleteAllIntents(session.user.tenantId);
  return NextResponse.json({ ok: true, deletedCount });
}
