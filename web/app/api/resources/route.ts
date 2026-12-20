// GET /api/resources - list the tenant's important resources, masked
// (token/secret shown only as "is one set" + last 4 - see lib/db.ts's
// toMaskedResource).
//
// POST /api/resources - create a new resource.
//
// Both role-gated to tenant_admin/super_admin, same precedent as
// Configuration Management - this table holds credentials.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import {
  createImportantResource,
  findActiveUserAccountByEmail,
  IMPORTANT_RESOURCE_CATEGORIES,
  listImportantResources,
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

export async function GET() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isResourceAdmin(session.user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const resources = await listImportantResources(session.user.tenantId);
  return NextResponse.json({ resources });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!isResourceAdmin(session.user.role)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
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

  const account = session.user.email ? await findActiveUserAccountByEmail(session.user.email, "google") : null;

  const resource = await createImportantResource({
    tenantId: session.user.tenantId,
    name,
    url: typeof body.url === "string" && body.url.trim() ? body.url.trim() : null,
    apiEndpoint: typeof body.apiEndpoint === "string" && body.apiEndpoint.trim() ? body.apiEndpoint.trim() : null,
    token: typeof body.token === "string" ? body.token : undefined,
    secret: typeof body.secret === "string" ? body.secret : undefined,
    category,
    description: typeof body.description === "string" && body.description.trim() ? body.description.trim() : null,
    additionalFields: parseAdditionalFields(body),
    userId: account?.userAccountId ?? null,
  });

  return NextResponse.json({ resource });
}
