// POST /api/resources/[id]/reveal - decrypt and return the real token and
// secret for one resource. A deliberately separate endpoint from the
// masked GET/PATCH responses - see lib/db.ts's getResourceSecrets doc
// comment and scripts/add_important_resources.sql's header comment for
// why this module (unlike Configuration Management) supports revealing a
// stored credential at all. Role-gated to tenant_admin/super_admin, same
// as every other route in this module.
//
// POST rather than GET deliberately - revealing a secret is a sensitive
// action with a side effect worth not having triggered by prefetching,
// a browser extension, or a shared/logged URL the way a GET could be.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getResourceSecrets } from "@/lib/db";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "tenant_admin" && session.user.role !== "super_admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const resourceId = Number(id);
  if (!Number.isInteger(resourceId)) {
    return NextResponse.json({ error: "invalid resource id" }, { status: 400 });
  }

  const secrets = await getResourceSecrets(session.user.tenantId, resourceId);
  if (!secrets) {
    return NextResponse.json({ error: "resource not found" }, { status: 404 });
  }
  return NextResponse.json(secrets);
}
