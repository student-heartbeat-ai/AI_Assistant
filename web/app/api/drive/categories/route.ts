// GET /api/drive/categories - a tenant's document category list, for the
// upload form's dropdown. Any logged-in tenant user.
//
// POST /api/drive/categories - create a new category. Admin-only
// (tenant_admin/super_admin) - same "managing the list vs. using it"
// split as document_categories' own design: browsing/uploading is for
// everyone, curating the category list itself is an admin action.

import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { createDocumentCategory, getDocumentCategories } from "@/lib/db";

export async function GET() {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const categories = await getDocumentCategories(session.user.tenantId);
  return NextResponse.json({ categories });
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user?.tenantId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (session.user.role !== "tenant_admin" && session.user.role !== "super_admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const categoryName = typeof body.categoryName === "string" ? body.categoryName.trim() : "";
  if (!categoryName) {
    return NextResponse.json({ error: "categoryName is required" }, { status: 400 });
  }

  try {
    const category = await createDocumentCategory(session.user.tenantId, categoryName);
    return NextResponse.json({ category });
  } catch (err) {
    // The UNIQUE(tenant_id, category_name) constraint is the expected
    // failure mode for a duplicate name - surface it as a normal 400
    // rather than a 500, since it's a validation problem, not a server error.
    const message = err instanceof Error ? err.message : "Failed to create category";
    const isDuplicate = message.includes("duplicate key") || message.includes("unique constraint");
    return NextResponse.json(
      { error: isDuplicate ? "A category with this name already exists" : message },
      { status: isDuplicate ? 400 : 500 },
    );
  }
}
