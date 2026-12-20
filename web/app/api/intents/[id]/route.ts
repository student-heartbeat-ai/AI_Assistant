// PATCH /api/intents/[id] - correct an intent's understood_intent/category/
// speaker. Does NOT re-trigger any downstream pipeline (see lib/db.ts's
// updateIntent doc comment) and is scoped to the logged-in user's own
// tenant_id, so one tenant can never edit another's intents even by
// guessing an id.
//
// DELETE /api/intents/[id] - permanently remove one intent (per-row delete
// in the table, and the recorder's "Clear" button). Same tenant scoping as
// PATCH. The confirmation step lives in the client - this route deletes
// unconditionally once called.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { deleteIntent, updateIntent } from "@/lib/db";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const body = await request.json();

  const understoodIntent = typeof body.understoodIntent === "string" ? body.understoodIntent : undefined;
  const categoryId = typeof body.categoryId === "number" ? body.categoryId : undefined;
  const userId = typeof body.userId === "number" ? body.userId : undefined;

  if (understoodIntent === undefined && categoryId === undefined && userId === undefined) {
    return NextResponse.json({ error: "no fields to update" }, { status: 400 });
  }

  const updated = await updateIntent({
    intentId: id,
    tenantId: session.user.tenantId,
    understoodIntent,
    categoryId,
    userId,
  });

  if (!updated) {
    return NextResponse.json({ error: "intent not found" }, { status: 404 });
  }

  return NextResponse.json({ intent: updated });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const deleted = await deleteIntent(id, session.user.tenantId);

  if (!deleted) {
    return NextResponse.json({ error: "intent not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
