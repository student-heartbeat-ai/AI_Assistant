// PATCH /api/resources/[id] - update a resource. token/secret follow the
// three-state convention (omit = unchanged, "" = clear, non-empty =
// replace) - see lib/db.ts's updateImportantResource.
//
// DELETE /api/resources/[id] - permanently remove a resource.
//
// Both role-gated to tenant_admin/super_admin, same as the collection route.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  deleteImportantResource,
  IMPORTANT_RESOURCE_CATEGORIES,
  updateImportantResource,
  type ResourceAdditionalField,
} from "@/lib/db";

function isResourceAdmin(role: string | undefined): boolean {
  return role === "tenant_admin" || role === "super_admin";
}

function parseAdditionalFields(body: any): (ResourceAdditionalField | null)[] {
  const raw = Array.isArray(body.additionalFields) ? body.additionalFields : [];
  const fields: (ResourceAdditionalField | null)[] = [];
  for (let i = 0; i < 4; i++) {
    const entry = raw[i];
    const label = typeof entry?.label === "string" ? entry.label.trim() : "";
    const value = typeof entry?.value === "string" ? entry.value : "";
    fields.push(label ? { label, value } : null);
  }
  return fields;
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isResourceAdmin(session.user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const resourceId = Number(id);
  if (!Number.isInteger(resourceId)) {
    return NextResponse.json({ error: "invalid resource id" }, { status: 400 });
  }

  const body = await request.json();
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const category = typeof body.category === "string" ? body.category : "";
  if (!name) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  if (!IMPORTANT_RESOURCE_CATEGORIES.includes(category)) {
    return NextResponse.json({ error: "category must be one of the fixed options" }, { status: 400 });
  }

  const resource = await updateImportantResource(session.user.tenantId, resourceId, {
    name,
    url: typeof body.url === "string" && body.url.trim() ? body.url.trim() : null,
    apiEndpoint: typeof body.apiEndpoint === "string" && body.apiEndpoint.trim() ? body.apiEndpoint.trim() : null,
    token: typeof body.token === "string" ? body.token : undefined,
    secret: typeof body.secret === "string" ? body.secret : undefined,
    category,
    description: typeof body.description === "string" && body.description.trim() ? body.description.trim() : null,
    additionalFields: parseAdditionalFields(body),
  });

  if (!resource) {
    return NextResponse.json({ error: "resource not found" }, { status: 404 });
  }
  return NextResponse.json({ resource });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isResourceAdmin(session.user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const { id } = await params;
  const resourceId = Number(id);
  if (!Number.isInteger(resourceId)) {
    return NextResponse.json({ error: "invalid resource id" }, { status: 400 });
  }

  const deleted = await deleteImportantResource(session.user.tenantId, resourceId);
  if (!deleted) {
    return NextResponse.json({ error: "resource not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
